import { rules } from "@shared/config";
import { isWeekday, localNow, type Day } from "@shared/dates";
import { isMilestoneActiveOn, isWindowOpen, lockLabel, openDays } from "@shared/reporting";
import { enqueue, newClientId, type QueuedItem } from "./offline";

/** Local version of the server's checks, so we don't queue something that's bound to be rejected. */
export function checkOfflineReport(date: string, timeZone: string, lockedWeek: string | null | undefined, weekOf: (d: string) => string) {
  const now = localNow(new Date(), timeZone);
  if (!isWeekday(date)) throw new Error("There are no daily reports on weekends.");
  if (!isWindowOpen(date, now, rules.graceHour)) throw new Error("Reports for that day have locked.");
  if (lockedWeek && lockedWeek === weekOf(now.date)) throw new Error("You're locked out of reporting this week.");
}

export async function queueReport(opts: {
  userId: string;
  teamId: string;
  date: string;
  milestoneId: string | null;
  milestoneClientId?: string | null;
  body: string;
  queue: QueuedItem[];
}) {
  // Writing the same report again offline replaces the queued one.
  const same = opts.queue.find(
    (q) =>
      q.kind === "report" &&
      q.teamId === opts.teamId &&
      q.data.date === opts.date &&
      (q.data.milestoneId ?? null) === (opts.milestoneId ?? null) &&
      (q.data.milestoneClientId ?? null) === (opts.milestoneClientId ?? null),
  );
  await enqueue({
    clientId: same?.clientId ?? newClientId(),
    userId: opts.userId,
    teamId: opts.teamId,
    kind: "report",
    capturedAt: same?.capturedAt ?? Date.now(),
    data: {
      date: opts.date,
      ...(opts.milestoneId ? { milestoneId: opts.milestoneId } : { milestoneClientId: opts.milestoneClientId }),
      body: opts.body.trim(),
    },
  });
}

// ── Merging queued entries into the Today view ───────────────────────


export interface TodayRow {
  id: string;
  /** Set for a milestone created offline that hasn't synced yet. */
  clientId?: string;
  name: string;
  type: "duration" | "daily";
  endDate: string | null;
  report: { body: string } | null;
  queued?: { body: string; status: "pending" | "rejected"; reason?: string } | null;
}
export interface TodayDay {
  date: Day;
  locksAt: string;
  isGrace: boolean;
  milestones: TodayRow[];
  freeform: { body: string } | null;
  queuedFreeform?: { body: string; status: "pending" | "rejected"; reason?: string } | null;
}

type ServerMilestone = { id: string; name: string; type: "duration" | "daily"; startDate: string; endDate: string | null; completedOn: string | null; failedOn: string | null };
type ServerDay = { date: string; locksAt: string; isGrace: boolean; milestones: { id: string; name: string; type: "duration" | "daily"; endDate: string | null; report: { body: string } | null }[]; freeform: { body: string } | null };

/**
 * Today's reporting list, with offline entries folded in. Offline, the list
 * is rebuilt from the cached milestones so it follows the device's clock.
 */
export function buildToday(opts: {
  online: boolean;
  serverDays: ServerDay[] | undefined;
  milestones: ServerMilestone[] | undefined;
  queue: QueuedItem[];
  timeZone: string;
}): TodayDay[] {
  const now = localNow(new Date(), opts.timeZone);
  let days: TodayDay[];
  if (opts.online && opts.serverDays) {
    days = opts.serverDays.map((d) => ({ ...d, milestones: d.milestones.map((m) => ({ ...m })) }));
  } else {
    days = openDays(now, rules.graceHour).map((date) => {
      const cached = opts.serverDays?.find((d) => d.date === date);
      return {
        date,
        locksAt: lockLabel(date, rules.graceHour),
        isGrace: date !== now.date,
        milestones: (opts.milestones ?? [])
          .filter((m) => isMilestoneActiveOn(m, date))
          .map((m) => ({ id: m.id, name: m.name, type: m.type, endDate: m.endDate, report: cached?.milestones.find((x) => x.id === m.id)?.report ?? null })),
        freeform: cached?.freeform ?? null,
      };
    });
  }

  const queuedMilestones = opts.queue.filter((q) => q.kind === "milestone");
  const reports = opts.queue.filter((q) => q.kind === "report");
  for (const day of days) {
    for (const q of queuedMilestones) {
      const start = (q.data.startDate as string | undefined) ?? localNow(new Date(q.capturedAt), opts.timeZone).date;
      const end = (q.data.endDate as string | undefined) ?? null;
      if (day.date < start || (end && day.date > end)) continue;
      day.milestones.push({ id: `queued:${q.clientId}`, clientId: q.clientId, name: String(q.data.name), type: q.data.type as "duration" | "daily", endDate: end, report: null });
    }
    for (const row of day.milestones) {
      const r = reports.find((q) => q.data.date === day.date && (row.clientId ? q.data.milestoneClientId === row.clientId : q.data.milestoneId === row.id));
      row.queued = r ? { body: String(r.data.body), status: r.status, reason: r.reason } : null;
    }
    const f = reports.find((q) => q.data.date === day.date && !q.data.milestoneId && !q.data.milestoneClientId);
    day.queuedFreeform = f ? { body: String(f.data.body), status: f.status, reason: f.reason } : null;
  }
  return days;
}

