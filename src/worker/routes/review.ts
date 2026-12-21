import { Hono } from "hono";
import { and, eq, gte, lte, or } from "drizzle-orm";
import { rules } from "@shared/config";
import { addDays, daysBetween, isValidDay, weekStart } from "@shared/dates";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { memberDays } from "../services/days";
import { loadReportThreads } from "./feed";

export const review = new Hono<AppEnv>().get("/:teamId/review", requireMember, async (c) => {
  const now = nowFor(c.var.team, c.var.user, c.var.now);
  const q = c.req.query("week");
  const start = weekStart(q && isValidDay(q) ? q : now.date);
  const end = addDays(start, 4); // Friday
  const members = await c.var.db
    .select({ userId: schema.teamMembers.userId, name: schema.users.name, role: schema.teamMembers.role })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.teamMembers.userId))
    .where(eq(schema.teamMembers.teamId, c.var.team.id));
  const ids = members.map((m) => m.userId);
  const days = await memberDays(c.var.db, c.var.team.id, ids, start, end, now);
  const ms = await c.var.db
    .select()
    .from(schema.milestones)
    .where(
      and(
        eq(schema.milestones.teamId, c.var.team.id),
        or(
          eq(schema.milestones.status, "active"),
          and(gte(schema.milestones.completedOn, start), lte(schema.milestones.completedOn, addDays(start, 6))),
          and(gte(schema.milestones.failedOn, start), lte(schema.milestones.failedOn, addDays(start, 7))),
        ),
      ),
    );
  const reportIds = [...days.values()].flat().flatMap((d) => d.entries.map((e) => e.reportId).filter((x): x is string => !!x));
  const threads = await loadReportThreads(c.var.db, c.var.user.id, reportIds);
  const tMap = new Map(threads.map((t) => [t.id, t]));

  const people = members.map((m) => {
    const mDays = (days.get(m.userId) ?? []).slice().reverse();
    const mine = ms.filter((x) => x.userId === m.userId);
    return {
      userId: m.userId,
      name: m.name,
      daysReported: mDays.filter((d) => d.submitted > 0).length,
      missedReports: mDays.reduce((n, d) => n + d.skipped, 0),
      days: mDays.map((d) => ({
        date: d.date,
        submitted: d.submitted,
        skipped: d.skipped,
        entries: d.entries.map((e) => ({ ...e, report: e.reportId ? tMap.get(e.reportId) ?? null : null })),
      })),
      completed: mine.filter((x) => x.status === "completed").map((x) => ({ id: x.id, name: x.name, on: x.completedOn })),
      failed: mine.filter((x) => x.status === "failed").map((x) => ({ id: x.id, name: x.name, on: x.failedOn })),
      approaching: mine
        .filter((x) => x.status === "active" && x.endDate && daysBetween(now.date, x.endDate) <= 7)
        .map((x) => ({ id: x.id, name: x.name, endDate: x.endDate, daysLeft: daysBetween(now.date, x.endDate!) })),
      active: mine.filter((x) => x.status === "active").map((x) => ({ id: x.id, name: x.name, type: x.type, endDate: x.endDate })),
    };
  });

  const topicRow = await c.var.db
    .select({ t: schema.topics, hostName: schema.users.name })
    .from(schema.topics)
    .leftJoin(schema.users, eq(schema.users.id, schema.topics.hostId))
    .where(and(eq(schema.topics.teamId, c.var.team.id), eq(schema.topics.weekStart, start)))
    .get();
  let topic = null;
  if (topicRow) {
    const ids = await c.var.db.select({ id: schema.reports.id }).from(schema.reports).where(eq(schema.reports.topicId, topicRow.t.id));
    topic = { ...topicRow.t, hostName: topicRow.hostName, notes: await loadReportThreads(c.var.db, c.var.user.id, ids.map((x) => x.id)) };
  }

  return c.json({
    topic,
    weekStart: start,
    weekEnd: end,
    previousWeek: addDays(start, -7),
    nextWeek: addDays(start, 7) <= now.date ? addDays(start, 7) : null,
    meetingLink: c.var.team.meetingLink,
    isAdmin: c.var.team.role === "admin",
    totals: {
      reports: threads.filter((t) => t.milestoneId).length,
      completed: people.reduce((n, p) => n + p.completed.length, 0),
      missed: people.reduce((n, p) => n + p.missedReports, 0),
      graceHour: rules.graceHour,
    },
    people,
  });
});
