import { Hono } from "hono";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { rules } from "@shared/config";
import { addDays, isValidDay, isWeekday, weekStart } from "@shared/dates";
import { isMilestoneActiveOn, isWindowOpen, lockLabel, openDays } from "@shared/reporting";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { ApiError, badRequest, body, forbidden, notFound } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { memberDays } from "../services/days";
import { notifyTeam } from "../services/notify";
import { loadReportThreads } from "./feed";

export const reports = new Hono<AppEnv>()
  .use("/:teamId/today", requireMember)
  .use("/:teamId/reports", requireMember)
  .use("/:teamId/history", requireMember)
  /** What the member can report on right now. */
  .get("/:teamId/today", async (c) => {
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const days = openDays(now, rules.graceHour);
    const ms = await c.var.db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.teamId, c.var.team.id), eq(schema.milestones.userId, c.var.user.id)));
    const mine = await c.var.db
      .select()
      .from(schema.reports)
      .where(and(eq(schema.reports.teamId, c.var.team.id), eq(schema.reports.userId, c.var.user.id)));
    const locked = c.var.team.lockedWeek === weekStart(now.date);
    return c.json({
      now,
      isWeekend: !isWeekday(now.date),
      lockout: locked ? { week: c.var.team.lockedWeek } : null,
      graceHour: rules.graceHour,
      days: days.map((d) => ({
        date: d,
        locksAt: lockLabel(d, rules.graceHour),
        isGrace: d !== now.date,
        milestones: ms
          .filter((m) => isMilestoneActiveOn(m, d))
          .map((m) => ({
            id: m.id,
            name: m.name,
            type: m.type,
            endDate: m.endDate,
            status: m.status,
            report: mine.find((r) => r.milestoneId === m.id && r.reportDate === d) ?? null,
          })),
        freeform: mine.find((r) => r.milestoneId === null && r.reportDate === d) ?? null,
      })),
    });
  })
  /** Create or update a report while its window is open. */
  .put("/:teamId/reports", async (c) => {
    const input = await body(
      c,
      z.object({
        date: z.string().refine(isValidDay, "Invalid date."),
        milestoneId: z.string().nullable(),
        body: z.string().trim().min(3, "Write a little about what you did.").max(rules.reportMaxLength),
      }),
    );
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    if (!isWeekday(input.date)) throw badRequest("There are no daily reports on weekends — the weekend review is the check-in.", "weekend");
    if (!isWindowOpen(input.date, now, rules.graceHour)) {
      throw new ApiError(423, "window_closed", `Reports for ${input.date} are locked. Each day stays open until ${String(rules.graceHour).padStart(2, "0")}:00 the next morning.`);
    }
    if (c.var.team.lockedWeek === weekStart(now.date)) {
      throw new ApiError(423, "locked_out", "You're locked out of reporting for the rest of this week. It resets on Monday.");
    }

    if (input.milestoneId) {
      const m = await c.var.db
        .select()
        .from(schema.milestones)
        .where(and(eq(schema.milestones.id, input.milestoneId), eq(schema.milestones.teamId, c.var.team.id)))
        .get();
      if (!m) throw notFound("Milestone not found.");
      if (m.userId !== c.var.user.id) throw forbidden("You can only report on your own milestones.", "not_owner");
      if (!isMilestoneActiveOn(m, input.date)) throw badRequest("This milestone isn't active on that day.");
    }

    const existing = await c.var.db
      .select()
      .from(schema.reports)
      .where(
        and(
          eq(schema.reports.teamId, c.var.team.id),
          eq(schema.reports.userId, c.var.user.id),
          eq(schema.reports.reportDate, input.date),
          input.milestoneId ? eq(schema.reports.milestoneId, input.milestoneId) : isNull(schema.reports.milestoneId),
        ),
      )
      .get();

    if (existing) {
      await c.var.db.update(schema.reports).set({ body: input.body, updatedAt: c.var.now }).where(eq(schema.reports.id, existing.id));
      return c.json({ id: existing.id, created: false });
    }
    const id = newId();
    try {
      await c.var.db.insert(schema.reports).values({
        id,
        teamId: c.var.team.id,
        userId: c.var.user.id,
        milestoneId: input.milestoneId,
        reportDate: input.date,
        body: input.body,
        createdAt: c.var.now,
      });
    } catch (e) {
      if (String(e).includes("UNIQUE")) throw new ApiError(409, "duplicate", "You've already reported on this for that day.");
      throw e;
    }
    await notifyTeam(c.var.db, c.var.team.id, c.var.user.id, "report_submitted", {
      reportId: id,
      from: c.var.user.name,
      date: input.date,
    });
    return c.json({ id, created: true }, 201);
  })
  /** Owner deletes one of their own entries; reactions, comments and flags cascade. */
  .delete("/:teamId/reports/:reportId", requireMember, async (c) => {
    const r = await c.var.db
      .select({ id: schema.reports.id, userId: schema.reports.userId })
      .from(schema.reports)
      .where(and(eq(schema.reports.id, c.req.param("reportId")), eq(schema.reports.teamId, c.var.team.id)))
      .get();
    if (!r) throw notFound("Entry not found.");
    if (r.userId !== c.var.user.id) throw forbidden("You can only delete your own entries.", "not_owner");
    await c.var.db.delete(schema.reports).where(eq(schema.reports.id, r.id));
    return c.json({ ok: true });
  })
  /** A member's reporting history, grouped by day, including skipped milestones. */
  .get("/:teamId/history", async (c) => {
    const userId = c.req.query("user") || c.var.user.id;
    const member = await c.var.db
      .select()
      .from(schema.teamMembers)
      .where(and(eq(schema.teamMembers.teamId, c.var.team.id), eq(schema.teamMembers.userId, userId)))
      .get();
    if (!member) throw notFound("Member not found.");
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const to = c.req.query("to") && isValidDay(c.req.query("to")!) ? c.req.query("to")! : now.date;
    const from = addDays(to, -13);
    const days = (await memberDays(c.var.db, c.var.team.id, [userId], from, to, now)).get(userId) ?? [];
    const ids = days.flatMap((d) => d.entries.map((e) => e.reportId).filter((x): x is string => !!x));
    const threads = await loadReportThreads(c.var.db, c.var.user.id, ids);
    const tMap = new Map(threads.map((t) => [t.id, t]));
    return c.json({
      from,
      to,
      earlierAvailable: from > member.joinedOn,
      days: days.map((d) => ({ ...d, entries: d.entries.map((e) => ({ ...e, report: e.reportId ? tMap.get(e.reportId) ?? null : null })) })),
    });
  });