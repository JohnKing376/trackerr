import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { rules } from "@shared/config";
import { dayRange, isWeekday, type Day, type LocalNow } from "@shared/dates";
import { isMilestoneActiveOn, reportState, type ReportState } from "@shared/reporting";
import type { DB } from "../env";
import { schema } from "../db/client";

export interface DayEntry {
  milestoneId: string | null;
  milestoneName: string | null;
  state: ReportState;
  reportId: string | null;
}

export interface DaySummary {
  date: Day;
  entries: DayEntry[];
  /** Active milestones with no report on a closed day. */
  skipped: number;
  submitted: number;
}

/**
 * Per member, per weekday: which milestones were active and whether each was
 * reported. This is what makes skipped milestones visible to the team.
 */
export async function memberDays(db: DB, teamId: string, userIds: string[], from: Day, to: Day, now: LocalNow) {
  if (!userIds.length) return new Map<string, DaySummary[]>();
  const [ms, rs, members] = await Promise.all([
    db.select().from(schema.milestones).where(and(eq(schema.milestones.teamId, teamId), inArray(schema.milestones.userId, userIds))),
    db
      .select({ id: schema.reports.id, userId: schema.reports.userId, milestoneId: schema.reports.milestoneId, topicId: schema.reports.topicId, day: schema.reports.reportDate })
      .from(schema.reports)
      .where(
        and(
          eq(schema.reports.teamId, teamId),
          inArray(schema.reports.userId, userIds),
          gte(schema.reports.reportDate, from),
          lte(schema.reports.reportDate, to),
        ),
      ),
    db
      .select({ userId: schema.teamMembers.userId, joinedOn: schema.teamMembers.joinedOn })
      .from(schema.teamMembers)
      .where(and(eq(schema.teamMembers.teamId, teamId), inArray(schema.teamMembers.userId, userIds))),
  ]);
  const joined = new Map(members.map((m) => [m.userId, m.joinedOn]));
  const out = new Map<string, DaySummary[]>();
  for (const uid of userIds) {
    const mine = ms.filter((m) => m.userId === uid);
    const reports = rs.filter((r) => r.userId === uid);
    const days: DaySummary[] = [];
    for (const d of dayRange(from, to)) {
      if (!isWeekday(d) || d < (joined.get(uid) ?? from)) continue;
      const entries: DayEntry[] = [];
      for (const m of mine) {
        if (!isMilestoneActiveOn(m, d)) continue;
        const r = reports.find((x) => x.milestoneId === m.id && x.day === d);
        entries.push({ milestoneId: m.id, milestoneName: m.name, state: reportState(d, now, rules.graceHour, !!r), reportId: r?.id ?? null });
      }
      const free = reports.find((x) => x.milestoneId === null && x.topicId === null && x.day === d);
      if (free) entries.push({ milestoneId: null, milestoneName: null, state: reportState(d, now, rules.graceHour, true), reportId: free.id });
      days.push({
        date: d,
        entries,
        skipped: entries.filter((e) => e.state === "missed").length,
        submitted: entries.filter((e) => e.milestoneId && e.reportId).length,
      });
    }
    out.set(uid, days.reverse());
  }
  return out;
}
