/** Calendar helpers. Dates are plain "YYYY-MM-DD" strings in a given timezone. */

export type Day = string; // YYYY-MM-DD

export interface LocalNow {
  date: Day;
  hour: number;
  minute: number;
}

/** The wall-clock date and time of `now` in `timeZone`. */
export function localNow(now: Date, timeZone: string): LocalNow {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function toUTC(day: Day): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(day: Day, n: number): Day {
  const dt = toUTC(day);
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday */
export function dayOfWeek(day: Day): number {
  return toUTC(day).getUTCDay();
}

export function isWeekday(day: Day): boolean {
  const d = dayOfWeek(day);
  return d >= 1 && d <= 5;
}

/** Monday of the week containing `day`. */
export function weekStart(day: Day): Day {
  const d = dayOfWeek(day);
  return addDays(day, d === 0 ? -6 : 1 - d);
}

export function previousWeekday(day: Day): Day {
  let d = addDays(day, -1);
  while (!isWeekday(d)) d = addDays(d, -1);
  return d;
}

/** Most recent weekday on or before `day`. */
export function weekdayOnOrBefore(day: Day): Day {
  let d = day;
  while (!isWeekday(d)) d = addDays(d, -1);
  return d;
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86_400_000);
}

/** Inclusive list of days from `from` to `to`. */
export function dayRange(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isValidDay(s: string): s is Day {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && toUTC(s).toISOString().slice(0, 10) === s;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Number of weekdays from `from` to `to`, inclusive. */
export function weekdaysBetween(from: Day, to: Day): number {
  if (to < from) return 0;
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isWeekday(d)) n++;
  return n;
}
