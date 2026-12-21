import { addDays, isWeekday, previousWeekday, weekStart, type Day, type LocalNow } from "./dates";

export type ReportState =
  | "upcoming" // the day hasn't started yet
  | "not_submitted" // window open, nothing written yet
  | "submitted" // written, still editable
  | "locked" // written, window closed
  | "missed" // nothing written, window closed
  | "weekend"; // no daily reports — weekend review instead

/**
 * A weekday's reporting window runs from 00:00 that day until `graceHour`
 * the next morning (local time). Weekends have no window.
 */
export function isWindowOpen(day: Day, now: LocalNow, graceHour: number): boolean {
  if (!isWeekday(day)) return false;
  if (now.date === day) return true;
  return now.date === addDays(day, 1) && now.hour < graceHour;
}

export function isWindowClosed(day: Day, now: LocalNow, graceHour: number): boolean {
  if (now.date < day) return false;
  return !isWindowOpen(day, now, graceHour);
}

export function reportState(day: Day, now: LocalNow, graceHour: number, hasReport: boolean): ReportState {
  if (!isWeekday(day)) return "weekend";
  if (now.date < day) return "upcoming";
  if (isWindowOpen(day, now, graceHour)) return hasReport ? "submitted" : "not_submitted";
  return hasReport ? "locked" : "missed";
}

/** Days a member can write reports for right now (today, plus yesterday during the grace window). */
export function openDays(now: LocalNow, graceHour: number): Day[] {
  const days: Day[] = [];
  const yesterday = addDays(now.date, -1);
  if (isWindowOpen(yesterday, now, graceHour)) days.push(yesterday);
  if (isWindowOpen(now.date, now, graceHour)) days.push(now.date);
  return days;
}

/** When the window for `day` closes, as a human string ("Tue 08:00"). */
export function lockLabel(day: Day, graceHour: number): string {
  const next = addDays(day, 1);
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dow = new Date(`${next}T00:00:00Z`).getUTCDay();
  return `${names[dow]} ${String(graceHour).padStart(2, "0")}:00`;
}

// ── Milestone activity ────────────────────────────────────────────────

export interface MilestoneSpan {
  type: "duration" | "daily";
  startDate: Day;
  endDate: Day | null; // current deadline for duration milestones
  completedOn: Day | null;
  failedOn: Day | null;
}

/** Was the milestone open for reporting on `day`? */
export function isMilestoneActiveOn(m: MilestoneSpan, day: Day): boolean {
  if (day < m.startDate) return false;
  if (m.type === "duration" && m.endDate && day > m.endDate) return false;
  if (m.completedOn && day > m.completedOn) return false;
  if (m.failedOn && day >= m.failedOn) return false;
  return true;
}

// ── Streaks and leaderboards ──────────────────────────────────────────

export interface StreakInput {
  reportDays: Set<Day>; // weekdays with at least one counting report
  joinedOn: Day;
  now: LocalNow;
  graceHour: number;
  /** If set, the streak can't reach back past this day (failure resets streak). */
  resetAfter?: Day | null;
}

/**
 * Current streak: consecutive weekdays with a report, ending at the latest
 * weekday. A day whose window is still open and has no report yet doesn't
 * break the streak — it just isn't counted yet. Weekends never break it.
 */
export function currentStreak({ reportDays, joinedOn, now, graceHour, resetAfter }: StreakInput): number {
  let d = isWeekday(now.date) ? now.date : previousWeekday(now.date);
  if (!reportDays.has(d) && !isWindowClosed(d, now, graceHour)) d = previousWeekday(d);
  // During the grace window, yesterday may also still be open.
  if (!reportDays.has(d) && isWindowOpen(d, now, graceHour)) d = previousWeekday(d);
  const floor = resetAfter && resetAfter > joinedOn ? addDays(resetAfter, 1) : joinedOn;
  let count = 0;
  while (d >= floor && reportDays.has(d)) {
    count++;
    d = previousWeekday(d);
  }
  return count;
}

export function longestStreak(reportDays: Set<Day>): number {
  const days = [...reportDays].filter(isWeekday).sort();
  let best = 0;
  let run = 0;
  let prev: Day | null = null;
  for (const d of days) {
    run = prev && previousWeekday(d) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function allTimeDays(reportDays: Set<Day>, joinedOn: Day): number {
  let n = 0;
  for (const d of reportDays) if (d >= joinedOn && isWeekday(d)) n++;
  return n;
}

export function thisWeekDays(reportDays: Set<Day>, today: Day): number {
  const start = weekStart(today);
  let n = 0;
  for (const d of reportDays) if (d >= start && d <= today && isWeekday(d)) n++;
  return n;
}

export interface Ranked<T> {
  rank: number;
  item: T;
}

/** Standard competition ranking (1, 2, 2, 4) by score desc, then streak desc. */
export function rank<T>(items: T[], score: (t: T) => number, tiebreak: (t: T) => number): Ranked<T>[] {
  const sorted = [...items].sort((a, b) => score(b) - score(a) || tiebreak(b) - tiebreak(a));
  return sorted.map((item, i) => {
    let r = i + 1;
    if (i > 0 && score(sorted[i - 1]) === score(item)) {
      let j = i;
      while (j > 0 && score(sorted[j - 1]) === score(item)) j--;
      r = j + 1;
    }
    return { rank: r, item };
  });
}

// ── Weekly topics ─────────────────────────────────────────────────────

/**
 * A weekly topic's notes stay open all week and through the weekend review,
 * until `graceHour` on the following Monday (local time).
 */
export function isTopicWindowOpen(weekStart: Day, now: LocalNow, graceHour: number): boolean {
  if (now.date < weekStart) return false;
  const nextMonday = addDays(weekStart, 7);
  if (now.date < nextMonday) return true;
  return now.date === nextMonday && now.hour < graceHour;
}

/** Topic weeks a member can still write in right now (this week, plus last week until Monday 08:00). */
export function openTopicWeeks(now: LocalNow, graceHour: number): Day[] {
  const thisWeek = weekStart(now.date);
  const lastWeek = addDays(thisWeek, -7);
  return [lastWeek, thisWeek].filter((w) => isTopicWindowOpen(w, now, graceHour));
}

/** Next host in rotation: the member after `lastHostId` in join order, wrapping around. */
export function nextHost(memberIdsInJoinOrder: string[], lastHostId: string | null): string | null {
  if (!memberIdsInJoinOrder.length) return null;
  if (!lastHostId) return memberIdsInJoinOrder[0];
  const i = memberIdsInJoinOrder.indexOf(lastHostId);
  return memberIdsInJoinOrder[(i + 1) % memberIdsInJoinOrder.length];
}
