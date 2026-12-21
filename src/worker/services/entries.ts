import { and, eq } from "drizzle-orm";
import { rules } from "@shared/config";
import { isWeekday, weekStart, type Day, type LocalNow } from "@shared/dates";
import { isMilestoneActiveOn, isWindowOpen } from "@shared/reporting";
import type { DB } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { ApiError, badRequest, forbidden, notFound } from "../lib/http";

/**
 * The rules every daily report must pass, judged at `now` — the request time
 * online, or the capture time for an entry made offline.
 */
export async function checkReport(
  db: DB,
  team: { id: string; lockedWeek: string | null },
  userId: string,
  input: { date: Day; milestoneId: string | null },
  now: LocalNow,
) {
  if (!isWeekday(input.date)) throw badRequest("There are no daily reports on weekends — the weekend review is the check-in.", "weekend");
  if (!isWindowOpen(input.date, now, rules.graceHour)) {
    throw new ApiError(
      423,
      "window_closed",
      `Reports for ${input.date} are locked. Each day stays open until ${String(rules.graceHour).padStart(2, "0")}:00 the next morning.`,
    );
  }
  if (team.lockedWeek === weekStart(now.date)) {
    throw new ApiError(423, "locked_out", "You're locked out of reporting for the rest of this week. It resets on Monday.");
  }
  if (input.milestoneId) {
    const m = await db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.id, input.milestoneId), eq(schema.milestones.teamId, team.id)))
      .get();
    if (!m) throw notFound("Milestone not found.");
    if (m.userId !== userId) throw forbidden("You can only report on your own milestones.", "not_owner");
    if (!isMilestoneActiveOn(m, input.date)) throw badRequest("This milestone isn't active on that day.", "milestone_inactive");
  }
}

export interface NewMilestone {
  type: "duration" | "daily";
  name: string;
  description?: string;
  startDate?: Day;
  endDate?: Day;
}

/** Validate and insert a milestone. `today` is the team-local date it's created on. */
export async function insertMilestone(
  db: DB,
  teamId: string,
  userId: string,
  input: NewMilestone,
  today: Day,
  at: Date,
  extra: { clientId?: string; offline?: boolean } = {},
) {
  const startDate = input.startDate ?? today;
  const endDate = input.type === "duration" ? (input.endDate ?? null) : null;
  if (input.type === "duration") {
    if (!endDate) throw badRequest("A duration milestone needs a deadline.");
    if (endDate < startDate) throw badRequest("The deadline must be on or after the start date.");
    if (endDate < today) throw badRequest("The deadline can't be in the past.");
  }
  const id = newId();
  await db.batch([
    db.insert(schema.milestones).values({
      id,
      createdAt: at,
      teamId,
      userId,
      name: input.name,
      description: input.description || null,
      type: input.type,
      startDate,
      endDate,
      originalEndDate: endDate,
      clientId: extra.clientId ?? null,
      offline: !!extra.offline,
    }),
    db.insert(schema.milestoneEvents).values({
      id: newId(),
      milestoneId: id,
      teamId,
      userId,
      kind: "created",
      data: { name: input.name, type: input.type, startDate, endDate, offline: !!extra.offline },
      createdAt: at,
    }),
  ]);
  return id;
}
