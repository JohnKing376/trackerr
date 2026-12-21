import { Hono } from "hono";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { addDays, isValidDay, weekdaysBetween } from "@shared/dates";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { badRequest, body, conflict, forbidden, notFound } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { notifyTeam } from "../services/notify";
import { loadReportThreads } from "./feed";
import { deletionCtx, requestDeletion } from "../services/deletion";

const day = z.string().refine(isValidDay, "Use a date like 2027-01-31.");

const createSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("duration"),
    name: z.string().trim().min(2, "Name the milestone.").max(100),
    description: z.string().trim().max(1000).optional(),
    startDate: day,
    endDate: day,
  }),
  z.object({
    type: z.literal("daily"),
    name: z.string().trim().min(2, "Name the milestone.").max(100),
    description: z.string().trim().max(1000).optional(),
    startDate: day.optional(),
  }),
]);

async function ownMilestone(c: { var: AppEnv["Variables"] }, id: string) {
  const m = await c.var.db
    .select()
    .from(schema.milestones)
    .where(and(eq(schema.milestones.id, id), eq(schema.milestones.teamId, c.var.team.id)))
    .get();
  if (!m) throw notFound("Milestone not found.");
  // Members own their milestones — nobody else, admins included, can change them.
  if (m.userId !== c.var.user.id) throw forbidden("Only the owner can change this milestone.", "not_owner");
  return m;
}

export const milestones = new Hono<AppEnv>()
  .use("/:teamId/milestones/*", requireMember)
  .use("/:teamId/milestones", requireMember)
  .get("/:teamId/milestones", async (c) => {
    const who = c.req.query("user");
    const userId = !who || who === "me" ? c.var.user.id : who;
    const rows = await c.var.db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.teamId, c.var.team.id), eq(schema.milestones.userId, userId)))
      .orderBy(asc(schema.milestones.status), desc(schema.milestones.createdAt));
    const counts = await c.var.db
      .select({ milestoneId: schema.reports.milestoneId, n: sql<number>`count(*)` })
      .from(schema.reports)
      .where(and(eq(schema.reports.teamId, c.var.team.id), eq(schema.reports.userId, userId)))
      .groupBy(schema.reports.milestoneId);
    const byId = new Map(counts.map((x) => [x.milestoneId, Number(x.n)]));
    const today = nowFor(c.var.team, c.var.user, c.var.now).date;
    return c.json(
      rows.map((m) => {
        const end = m.status === "completed" ? m.completedOn : m.status === "failed" ? addDays(m.failedOn!, -1) : m.endDate;
        return {
          ...m,
          reportCount: byId.get(m.id) ?? 0,
          totalWeekdays: m.type === "duration" && m.endDate ? weekdaysBetween(m.startDate, m.endDate) : null,
          elapsedWeekdays: weekdaysBetween(m.startDate, end && end < today ? end : today),
        };
      }),
    );
  })
  .post("/:teamId/milestones", async (c) => {
    const input = await body(c, createSchema);
    const today = nowFor(c.var.team, c.var.user, c.var.now).date;
    const startDate = input.startDate ?? today;
    if (input.type === "duration") {
      if (input.endDate < input.startDate) throw badRequest("The deadline must be on or after the start date.");
      if (input.endDate < today) throw badRequest("The deadline can't be in the past.");
    }
    const id = newId();
    const endDate = input.type === "duration" ? input.endDate : null;
    await c.var.db.batch([
      c.var.db.insert(schema.milestones).values({
        id,
        createdAt: c.var.now,
        teamId: c.var.team.id,
        userId: c.var.user.id,
        name: input.name,
        description: input.description || null,
        type: input.type,
        startDate,
        endDate,
        originalEndDate: endDate,
      }),
      c.var.db.insert(schema.milestoneEvents).values({
        id: newId(),
        milestoneId: id,
        teamId: c.var.team.id,
        userId: c.var.user.id,
        kind: "created",
        data: { name: input.name, type: input.type, startDate, endDate },
        createdAt: c.var.now,
      }),
    ]);
    return c.json({ id }, 201);
  })
  .get("/:teamId/milestones/:id", async (c) => {
    const m = await c.var.db
      .select({ m: schema.milestones, ownerName: schema.users.name })
      .from(schema.milestones)
      .innerJoin(schema.users, eq(schema.users.id, schema.milestones.userId))
      .where(and(eq(schema.milestones.id, c.req.param("id")), eq(schema.milestones.teamId, c.var.team.id)))
      .get();
    if (!m) throw notFound("Milestone not found.");
    const [events, reportRows] = await Promise.all([
      c.var.db
        .select()
        .from(schema.milestoneEvents)
        .where(eq(schema.milestoneEvents.milestoneId, m.m.id))
        .orderBy(desc(schema.milestoneEvents.createdAt)),
      c.var.db
        .select({ id: schema.reports.id })
        .from(schema.reports)
        .where(eq(schema.reports.milestoneId, m.m.id))
        .orderBy(desc(schema.reports.reportDate)),
    ]);
    const reports = await loadReportThreads(c.var.db, c.var.user.id, reportRows.map((r) => r.id));
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    return c.json({
      milestone: { ...m.m, ownerName: m.ownerName, isOwner: m.m.userId === c.var.user.id },
      events,
      reports,
      now,
    });
  })
  .patch("/:teamId/milestones/:id", async (c) => {
    const m = await ownMilestone(c, c.req.param("id"));
    const input = await body(
      c,
      z.object({ name: z.string().trim().min(2).max(100).optional(), description: z.string().trim().max(1000).nullable().optional() }),
    );
    await c.var.db.update(schema.milestones).set(input).where(eq(schema.milestones.id, m.id));
    return c.json({ ok: true });
  })
  /** Deletes the milestone; events, reports, reactions, comments and flags go with it (FK cascade). */
  .delete("/:teamId/milestones/:id", async (c) => {
    const reason = c.req.query("reason")?.slice(0, 300);
    const out = await requestDeletion(c.var.db, deletionCtx(c), "milestone", c.req.param("id"), reason);
    return "requested" in out ? c.json(out, 202) : c.json(out, 200);
  })

  .post("/:teamId/milestones/:id/extend", async (c) => {
    const m = await ownMilestone(c, c.req.param("id"));
    const { endDate } = await body(c, z.object({ endDate: day }));
    const today = nowFor(c.var.team, c.var.user, c.var.now).date;
    if (m.type !== "duration" || !m.endDate) throw badRequest("Only duration milestones have a deadline to extend.");
    if (m.status !== "active") throw conflict("Only active milestones can be extended.");
    if (m.extendedAt) throw conflict("This milestone has already used its one extension.", "already_extended");
    if (today > m.endDate) throw conflict("The deadline has already passed.", "deadline_passed");
    if (endDate <= m.endDate) throw badRequest("The new deadline must be later than the current one.");
    // Conditional update guards against a double-submit race.
    const updated = await c.var.db
      .update(schema.milestones)
      .set({ endDate, extendedAt: c.var.now })
      .where(and(eq(schema.milestones.id, m.id), eq(schema.milestones.status, "active")))
      .returning({ id: schema.milestones.id });
    if (!updated.length) throw conflict("This milestone can't be extended right now.");
    await c.var.db.insert(schema.milestoneEvents).values({
      id: newId(),
      milestoneId: m.id,
      teamId: m.teamId,
      userId: m.userId,
      kind: "extended",
      data: { from: m.endDate, to: endDate },
      createdAt: c.var.now,
    });
    await notifyTeam(c.var.db, m.teamId, m.userId, "milestone_extended", {
      milestoneId: m.id,
      name: m.name,
      owner: c.var.user.name,
      from: m.endDate,
      to: endDate,
    });
    return c.json({ ok: true });
  })
  .post("/:teamId/milestones/:id/complete", async (c) => {
    const m = await ownMilestone(c, c.req.param("id"));
    if (m.status !== "active") throw conflict("This milestone is already closed.");
    const today = nowFor(c.var.team, c.var.user, c.var.now).date;
    await c.var.db
      .update(schema.milestones)
      .set({ status: "completed", completedOn: today })
      .where(eq(schema.milestones.id, m.id));
    await c.var.db.insert(schema.milestoneEvents).values({
      id: newId(),
      milestoneId: m.id,
      teamId: m.teamId,
      userId: m.userId,
      kind: "completed",
      data: { on: today },
      createdAt: c.var.now,
    });
    await notifyTeam(c.var.db, m.teamId, m.userId, "milestone_completed", { milestoneId: m.id, name: m.name, owner: c.var.user.name });
    return c.json({ ok: true });
  });