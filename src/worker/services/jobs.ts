import { and, eq, isNotNull, lt } from "drizzle-orm";
import { rules } from "@shared/config";
import { addDays, isWeekday, localNow, weekStart } from "@shared/dates";
import { isMilestoneActiveOn } from "@shared/reporting";
import type { DB, Env } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { notifyTeam } from "./notify";
import { reportingTimezone } from "./time";
import { sendWhatsApp, whatsappConfigured } from "./whatsapp";
import { ensureTopic } from "./topics";

/** Mark duration milestones whose deadline day has fully passed (team time) as Failed. */
export async function failOverdueMilestones(db: DB, at = new Date()) {
  const teams = await db.select({ id: schema.teams.id, timezone: schema.teams.timezone }).from(schema.teams);
  let failed = 0;
  for (const team of teams) {
    const today = localNow(at, team.timezone).date;
    const overdue = await db
      .select({ m: schema.milestones, ownerName: schema.users.name })
      .from(schema.milestones)
      .innerJoin(schema.users, eq(schema.users.id, schema.milestones.userId))
      .where(
        and(
          eq(schema.milestones.teamId, team.id),
          eq(schema.milestones.status, "active"),
          eq(schema.milestones.type, "duration"),
          isNotNull(schema.milestones.endDate),
          lt(schema.milestones.endDate, today),
        ),
      );
    for (const { m, ownerName } of overdue) {
      const failedOn = addDays(m.endDate!, 1);
      // Conditional update so two overlapping runs can't fail it twice.
      const res = await db
        .update(schema.milestones)
        .set({ status: "failed", failedOn })
        .where(and(eq(schema.milestones.id, m.id), eq(schema.milestones.status, "active")))
        .returning({ id: schema.milestones.id });
      if (!res.length) continue;
      failed++;
      await db.insert(schema.milestoneEvents).values({
        id: newId(),
        milestoneId: m.id,
        teamId: m.teamId,
        userId: m.userId,
        kind: "failed",
        data: { deadline: m.endDate, failedOn },
        createdAt: at,
      });
      await notifyTeam(db, m.teamId, null, "milestone_failed", {
        milestoneId: m.id,
        name: m.name,
        owner: ownerName,
        ownerId: m.userId,
        deadline: m.endDate,
      });
    }
  }
  return failed;
}

/** Evening WhatsApp reminder to members who haven't reported yet today. */
export async function sendEveningReminders(db: DB, env: Env, at = new Date()) {
  if (!whatsappConfigured(env)) return { sent: 0, skipped: "not_configured" as const };
  const rows = await db
    .select({
      teamId: schema.teams.id,
      teamName: schema.teams.name,
      teamTz: schema.teams.timezone,
      userId: schema.users.id,
      name: schema.users.name,
      userTz: schema.users.timezone,
      phone: schema.users.whatsappNumber,
      lockedWeek: schema.teamMembers.lockedWeek,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.teams, eq(schema.teams.id, schema.teamMembers.teamId))
    .innerJoin(schema.users, eq(schema.users.id, schema.teamMembers.userId))
    .where(and(eq(schema.users.whatsappOptIn, true), isNotNull(schema.users.whatsappNumber)));

  let sent = 0;
  for (const r of rows) {
    const now = localNow(at, reportingTimezone({ timezone: r.teamTz }, { timezone: r.userTz }));
    if (!isWeekday(now.date) || now.hour < rules.reminderHour) continue;
    if (r.lockedWeek === weekStart(now.date)) continue;

    const ms = await db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.teamId, r.teamId), eq(schema.milestones.userId, r.userId)));
    if (!ms.some((m) => isMilestoneActiveOn(m, now.date))) continue;
    const reported = await db
      .select({ id: schema.reports.id })
      .from(schema.reports)
      .where(
        and(
          eq(schema.reports.teamId, r.teamId),
          eq(schema.reports.userId, r.userId),
          eq(schema.reports.reportDate, now.date),
          isNotNull(schema.reports.milestoneId),
        ),
      )
      .get();
    if (reported) continue;

    // Claim the slot first — the primary key makes duplicate reminders impossible.
    const claimed = await db
      .insert(schema.reminderLog)
      .values({ userId: r.userId, teamId: r.teamId, reportDate: now.date, status: "sent" })
      .onConflictDoNothing()
      .returning({ userId: schema.reminderLog.userId });
    if (!claimed.length) continue;
    try {
      await sendWhatsApp(env, r.phone!, r.name.split(" ")[0], r.teamName);
      sent++;
    } catch (e) {
      await db
        .update(schema.reminderLog)
        .set({ status: "failed", error: String(e).slice(0, 300) })
        .where(
          and(
            eq(schema.reminderLog.userId, r.userId),
            eq(schema.reminderLog.teamId, r.teamId),
            eq(schema.reminderLog.reportDate, now.date),
          ),
        );
    }
  }
  return { sent };
}

/** Make sure every team has this week's topic, so the host is told on Monday. */
export async function ensureWeeklyTopics(db: DB, at = new Date()) {
  const teams = await db.select({ id: schema.teams.id, timezone: schema.teams.timezone }).from(schema.teams);
  for (const t of teams) await ensureTopic(db, t.id, weekStart(localNow(at, t.timezone).date), at);
}
