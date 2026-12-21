import { and, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import { rules } from "@shared/config";
import { addDays, weekStart, type Day, type LocalNow } from "@shared/dates";
import { allTimeDays, currentStreak, longestStreak, thisWeekDays } from "@shared/reporting";
import type { DB } from "../env";
import { schema } from "../db/client";

export interface MemberStats {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "member";
  joinedOn: Day;
  lockedWeek: Day | null;
  currentStreak: number;
  longestStreak: number;
  allTimeDays: number;
  thisWeekDays: number;
  reportDays: Day[];
}

/** Streak and leaderboard numbers for every member of a team, from report records. */
export async function teamMemberStats(db: DB, teamId: string, now: LocalNow, onlyUserIds?: string[]): Promise<MemberStats[]> {
  const members = await db
    .select({
      userId: schema.teamMembers.userId,
      role: schema.teamMembers.role,
      joinedOn: schema.teamMembers.joinedOn,
      lockedWeek: schema.teamMembers.lockedWeek,
      name: schema.users.name,
      email: schema.users.email,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.teamMembers.userId))
    .where(
      onlyUserIds?.length
        ? and(eq(schema.teamMembers.teamId, teamId), inArray(schema.teamMembers.userId, onlyUserIds))
        : eq(schema.teamMembers.teamId, teamId),
    );

  const conds = [eq(schema.reports.teamId, teamId)];
  if (!rules.freeformCountsForStreak) conds.push(or(isNotNull(schema.reports.milestoneId), isNotNull(schema.reports.topicId))!);
  const rows = await db
    .selectDistinct({ userId: schema.reports.userId, day: schema.reports.reportDate, isTopic: sql<number>`${schema.reports.topicId} IS NOT NULL` })
    .from(schema.reports)
    .where(and(...conds));

  // Streaks count milestone reports and weekly topic notes; leaderboards count milestone reports only.
  const byUser = new Map<string, Set<Day>>();
  const streakByUser = new Map<string, Set<Day>>();
  for (const r of rows) {
    if (!streakByUser.has(r.userId)) streakByUser.set(r.userId, new Set());
    streakByUser.get(r.userId)!.add(r.day);
    if (Number(r.isTopic)) continue;
    if (!byUser.has(r.userId)) byUser.set(r.userId, new Set());
    byUser.get(r.userId)!.add(r.day);
  }

  const lastFailure = new Map<string, Day>();
  if (rules.failureResetsStreak) {
    const fails = await db
      .select({ userId: schema.milestones.userId, day: sql<string>`max(${schema.milestones.failedOn})` })
      .from(schema.milestones)
      .where(and(eq(schema.milestones.teamId, teamId), eq(schema.milestones.status, "failed")))
      .groupBy(schema.milestones.userId);
    for (const f of fails) if (f.day) lastFailure.set(f.userId, f.day);
  }

  return members.map((m) => {
    const days = byUser.get(m.userId) ?? new Set<Day>();
    const streakDays = streakByUser.get(m.userId) ?? new Set<Day>();
    return {
      ...m,
      currentStreak: currentStreak({
        reportDays: streakDays,
        joinedOn: m.joinedOn,
        now,
        graceHour: rules.graceHour,
        resetAfter: lastFailure.get(m.userId) ?? null,
      }),
      longestStreak: longestStreak(streakDays),
      allTimeDays: allTimeDays(days, m.joinedOn),
      thisWeekDays: thisWeekDays(days, now.date),
      reportDays: [...days].sort(),
    };
  });
}

/** Reports per day for the activity graph (last 53 weeks). */
export async function activityGraph(db: DB, userId: string, today: Day, scope: "team" | "all", teamId: string | null) {
  const from = addDays(weekStart(today), -52 * 7 - 1);
  const conds = [eq(schema.reports.userId, userId), gte(schema.reports.reportDate, from)];
  if (scope === "team" && teamId) conds.push(eq(schema.reports.teamId, teamId));
  const rows = await db
    .select({ day: schema.reports.reportDate, count: sql<number>`count(*)` })
    .from(schema.reports)
    .where(and(...conds))
    .groupBy(schema.reports.reportDate);
  return { from, to: today, scope, days: Object.fromEntries(rows.map((r) => [r.day, Number(r.count)])) as Record<Day, number> };
}
