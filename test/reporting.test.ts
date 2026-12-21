import { describe, expect, test } from "bun:test";
import { localNow, weekStart, previousWeekday, addDays, isWeekday } from "../src/shared/dates";
import {
  isWindowOpen,
  reportState,
  openDays,
  currentStreak,
  longestStreak,
  allTimeDays,
  thisWeekDays,
  isMilestoneActiveOn,
  rank,
} from "../src/shared/reporting";

// 2027-01-04 is a Monday.
const MON = "2027-01-04";
const TUE = "2027-01-05";
const FRI = "2027-01-08";
const SAT = "2027-01-09";
const SUN = "2027-01-10";
const NEXT_MON = "2027-01-11";

const at = (date: string, hour = 12) => ({ date, hour, minute: 0 });

describe("dates", () => {
  test("localNow respects timezone (Lagos is UTC+1)", () => {
    const n = localNow(new Date("2027-01-04T23:30:00Z"), "Africa/Lagos");
    expect(n.date).toBe(TUE);
    expect(n.hour).toBe(0);
  });
  test("weekStart is Monday", () => {
    expect(weekStart(SUN)).toBe(MON);
    expect(weekStart(MON)).toBe(MON);
    expect(weekStart(FRI)).toBe(MON);
  });
  test("previousWeekday skips weekends", () => {
    expect(previousWeekday(NEXT_MON)).toBe(FRI);
    expect(previousWeekday(TUE)).toBe(MON);
  });
});

describe("reporting window", () => {
  test("open all of the day itself", () => {
    expect(isWindowOpen(MON, at(MON, 0), 8)).toBe(true);
    expect(isWindowOpen(MON, at(MON, 23), 8)).toBe(true);
  });
  test("grace window until 08:00 next morning", () => {
    expect(isWindowOpen(MON, at(TUE, 7), 8)).toBe(true);
    expect(isWindowOpen(MON, at(TUE, 8), 8)).toBe(false);
  });
  test("Friday's grace runs into Saturday morning", () => {
    expect(isWindowOpen(FRI, at(SAT, 7), 8)).toBe(true);
    expect(isWindowOpen(FRI, at(SAT, 9), 8)).toBe(false);
  });
  test("weekends never open", () => {
    expect(isWindowOpen(SAT, at(SAT), 8)).toBe(false);
    expect(reportState(SUN, at(SUN), 8, false)).toBe("weekend");
  });
  test("states", () => {
    expect(reportState(TUE, at(MON), 8, false)).toBe("upcoming");
    expect(reportState(MON, at(MON), 8, false)).toBe("not_submitted");
    expect(reportState(MON, at(MON), 8, true)).toBe("submitted");
    expect(reportState(MON, at(TUE, 9), 8, true)).toBe("locked");
    expect(reportState(MON, at(TUE, 9), 8, false)).toBe("missed");
  });
  test("openDays lists yesterday during grace", () => {
    expect(openDays(at(TUE, 7), 8)).toEqual([MON, TUE]);
    expect(openDays(at(TUE, 9), 8)).toEqual([TUE]);
    expect(openDays(at(SAT, 7), 8)).toEqual([FRI]);
    expect(openDays(at(SUN, 12), 8)).toEqual([]);
  });
});

describe("milestone activity", () => {
  const base = { type: "duration" as const, startDate: MON, endDate: FRI, completedOn: null, failedOn: null };
  test("inside the span", () => {
    expect(isMilestoneActiveOn(base, TUE)).toBe(true);
    expect(isMilestoneActiveOn(base, addDays(FRI, 3))).toBe(false);
  });
  test("completed milestones stop after completion day", () => {
    expect(isMilestoneActiveOn({ ...base, completedOn: TUE }, TUE)).toBe(true);
    expect(isMilestoneActiveOn({ ...base, completedOn: TUE }, addDays(TUE, 1))).toBe(false);
  });
  test("daily milestones have no end", () => {
    expect(isMilestoneActiveOn({ ...base, type: "daily", endDate: null }, "2027-06-01")).toBe(true);
  });
});

describe("streaks", () => {
  const days = (...d: string[]) => new Set(d);
  test("counts consecutive weekdays, weekends don't break it", () => {
    const r = days(FRI, NEXT_MON);
    expect(currentStreak({ reportDays: r, joinedOn: MON, now: at(NEXT_MON), graceHour: 8 })).toBe(2);
  });
  test("today not yet reported doesn't break the streak", () => {
    const r = days(MON);
    expect(currentStreak({ reportDays: r, joinedOn: MON, now: at(TUE, 15), graceHour: 8 })).toBe(1);
  });
  test("a missed weekday resets it", () => {
    const r = days(MON);
    expect(currentStreak({ reportDays: r, joinedOn: MON, now: at(addDays(TUE, 1), 15), graceHour: 8 })).toBe(0);
  });
  test("grace window: yesterday unreported but still open", () => {
    const r = days(MON);
    // Wed 07:00 — Tue still open, Wed open. Streak should still show Monday.
    expect(currentStreak({ reportDays: r, joinedOn: MON, now: at(addDays(TUE, 1), 7), graceHour: 8 })).toBe(1);
  });
  test("weekend: streak holds through Saturday and Sunday", () => {
    const r = days(MON, TUE, "2027-01-06", "2027-01-07", FRI);
    expect(currentStreak({ reportDays: r, joinedOn: MON, now: at(SUN), graceHour: 8 })).toBe(5);
  });
  test("failure reset floor", () => {
    const r = days(MON, TUE, "2027-01-06");
    expect(
      currentStreak({ reportDays: r, joinedOn: MON, now: at("2027-01-06"), graceHour: 8, resetAfter: TUE }),
    ).toBe(1);
  });
  test("longest streak across a weekend", () => {
    expect(longestStreak(days(MON, TUE, FRI, NEXT_MON, addDays(NEXT_MON, 1)))).toBe(3);
  });
});

describe("leaderboards", () => {
  test("all-time counts weekdays since joining", () => {
    expect(allTimeDays(new Set(["2026-12-31", MON, TUE, SAT]), MON)).toBe(2);
  });
  test("this week resets on Monday", () => {
    const r = new Set([FRI, NEXT_MON]);
    expect(thisWeekDays(r, NEXT_MON)).toBe(1);
    expect(thisWeekDays(r, FRI)).toBe(1);
  });
  test("ranking gives ties the same rank", () => {
    const ranked = rank([{ s: 3 }, { s: 5 }, { s: 3 }, { s: 1 }], (x) => x.s, () => 0);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });
  test("weekday sanity", () => {
    expect(isWeekday(MON)).toBe(true);
    expect(isWeekday(SAT)).toBe(false);
  });
});

import { isTopicWindowOpen, openTopicWeeks, nextHost } from "../src/shared/reporting";

describe("weekly topics", () => {
  test("open all week, through the weekend, until Monday 08:00", () => {
    expect(isTopicWindowOpen(MON, at(SUN, 23), 8)).toBe(true);
    expect(isTopicWindowOpen(MON, at(NEXT_MON, 7), 8)).toBe(true);
    expect(isTopicWindowOpen(MON, at(NEXT_MON, 8), 8)).toBe(false);
  });
  test("Monday morning: last week's topic and this week's are both open", () => {
    expect(openTopicWeeks(at(NEXT_MON, 7), 8)).toEqual([MON, NEXT_MON]);
    expect(openTopicWeeks(at(NEXT_MON, 9), 8)).toEqual([NEXT_MON]);
  });
  test("hosting rotates in join order and wraps", () => {
    expect(nextHost(["a", "b", "c"], null)).toBe("a");
    expect(nextHost(["a", "b", "c"], "a")).toBe("b");
    expect(nextHost(["a", "b", "c"], "c")).toBe("a");
    expect(nextHost(["a", "b"], "gone")).toBe("a");
  });
});
