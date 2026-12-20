import { Hono } from "hono";
import { and, asc, desc, eq } from "drizzle-orm";
import { rules } from "@shared/config";
import { addDays, daysBetween, weekStart } from "@shared/dates";
import { rank } from "@shared/reporting";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { notFound } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { activityGraph, teamMemberStats } from "../services/stats";
import { loadReportThreads } from "./feed";

export const stats = new Hono<AppEnv>()
  .use("/:teamId/dashboard", requireMember)
  .use("/:teamId/leaderboard", requireMember)
  .use("/:teamId/members/:userId", requireMember)
  .get("/:teamId/dashboard", async (c) => {
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const [me] = await teamMemberStats(c.var.db, c.var.team.id, now, [c.var.user.id]);
    const ms = await c.var.db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.teamId, c.var.team.id), eq(schema.milestones.userId, c.var.user.id)));
    const active = ms.filter((m) => m.status === "active");
    const upcoming = active
      .filter((m) => m.type === "duration" && m.endDate)
      .map((m) => ({ id: m.id, name: m.name, endDate: m.endDate!, daysLeft: daysBetween(now.date, m.endDate!), extended: !!m.extendedAt }))
      .sort((a, b) => a.endDate.localeCompare(b.endDate))
      .slice(0, 5);
    const recentIds = await c.var.db
      .select({ id: schema.reports.id })
      .from(schema.reports)
      .where(eq(schema.reports.teamId, c.var.team.id))
      .orderBy(desc(schema.reports.createdAt))
      .limit(6);
    const recent = await loadReportThreads(c.var.db, c.var.user.id, recentIds.map((r) => r.id));
    const graph = await activityGraph(c.var.db, c.var.user.id, now.date, "team", c.var.team.id);
    return c.json({
      now,
      stats: {
        currentStreak: me?.currentStreak ?? 0,
        longestStreak: me?.longestStreak ?? 0,
        reportsThisWeek: me?.thisWeekDays ?? 0,
        activeMilestones: active.length,
        completedMilestones: ms.filter((m) => m.status === "completed").length,
        failedMilestones: ms.filter((m) => m.status === "failed").length,
      },
      upcoming,
      deadlineWarningDays: rules.deadlineWarningDays,
      recent,
      graph,
    });
  })
  .get("/:teamId/leaderboard", async (c) => {
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const members = await teamMemberStats(c.var.db, c.var.team.id, now);
    const row = (m: (typeof members)[number]) => ({
      userId: m.userId,
      name: m.name,
      currentStreak: m.currentStreak,
      allTimeDays: m.allTimeDays,
      thisWeekDays: m.thisWeekDays,
      isMe: m.userId === c.var.user.id,
    });
    return c.json({
      weekStart: weekStart(now.date),
      allTime: rank(members, (m) => m.allTimeDays, (m) => m.currentStreak).map((r) => ({ rank: r.rank, ...row(r.item) })),
      thisWeek: rank(members, (m) => m.thisWeekDays, (m) => m.currentStreak).map((r) => ({ rank: r.rank, ...row(r.item) })),
    });
  })
  /** Profile view of a member inside a team: stats, milestones, graph. */
  .get("/:teamId/members/:userId", async (c) => {
    const userId = c.req.param("userId") === "me" ? c.var.user.id : c.req.param("userId");
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const [m] = await teamMemberStats(c.var.db, c.var.team.id, now, [userId]);
    if (!m) throw notFound("Member not found.");
    const scope = (c.req.query("scope") as "team" | "all") || rules.activityGraphScope;
    const ms = await c.var.db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.teamId, c.var.team.id), eq(schema.milestones.userId, userId)))
      .orderBy(asc(schema.milestones.status), desc(schema.milestones.createdAt));
    const weekStartDay = weekStart(now.date);
    const elapsed = Math.min(5, Math.max(1, daysBetween(weekStartDay, now.date) + 1));
    const { reportDays, ...rest } = m;
    return c.json({
      member: { ...rest, isMe: userId === c.var.user.id },
      weeklyConsistency: { reported: m.thisWeekDays, possible: elapsed },
      recentDays: reportDays.filter((d) => d >= addDays(now.date, -27)),
      milestones: ms,
      graph: await activityGraph(c.var.db, userId, now.date, scope === "all" ? "all" : "team", c.var.team.id),
    });
  });

