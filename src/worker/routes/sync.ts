import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { rules } from "@shared/config";
import { isValidDay } from "@shared/dates";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { ApiError, body, isUniqueViolation } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { checkReport, insertMilestone } from "../services/entries";
import { notifyTeam } from "../services/notify";
import { createSchema } from "./milestones";

const SKEW_MS = 2 * 60 * 1000; // tolerance for device clocks

const item = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("milestone"),
    clientId: z.string().min(8).max(64),
    capturedAt: z.number().int(),
    data: createSchema,
  }),
  z.object({
    kind: z.literal("report"),
    clientId: z.string().min(8).max(64),
    capturedAt: z.number().int(),
    data: z.object({
      date: z.string().refine(isValidDay, "Invalid date."),
      /** A milestone already on the server… */
      milestoneId: z.string().nullable().optional(),
      /** …or one created offline earlier in the queue. */
      milestoneClientId: z.string().nullable().optional(),
      body: z.string().trim().min(3, "Write a little about what you did.").max(rules.reportMaxLength),
    }),
  }),
]);

export type SyncResult = { clientId: string; status: "synced"; id: string } | { clientId: string; status: "rejected"; code: string; reason: string };

/**
 * Entries made offline, applied in order. Each one is judged by the time it
 * was captured, with the same rules as online. Re-sending an item is safe:
 * its clientId makes it idempotent.
 */
export const sync = new Hono<AppEnv>().post("/:teamId/sync", requireMember, async (c) => {
  const { items } = await body(c, z.object({ items: z.array(item).min(1).max(100) }));
  const db = c.var.db;
  const userId = c.var.user.id;
  const serverNow = c.var.now.getTime();
  // Captures must come after this device's last contact before going offline.
  const lowerBound = (c.var.session.gapStart ?? c.var.session.lastSeenAt)?.getTime() ?? 0;
  const results: SyncResult[] = [];

  for (const it of items) {
    try {
      // Already synced (a retry): report the existing id.
      const existing =
        it.kind === "milestone"
          ? await db
              .select({ id: schema.milestones.id })
              .from(schema.milestones)
              .where(and(eq(schema.milestones.userId, userId), eq(schema.milestones.clientId, it.clientId)))
              .get()
          : await db
              .select({ id: schema.reports.id })
              .from(schema.reports)
              .where(and(eq(schema.reports.userId, userId), eq(schema.reports.clientId, it.clientId)))
              .get();
      if (existing) {
        results.push({ clientId: it.clientId, status: "synced", id: existing.id });
        continue;
      }

      if (it.capturedAt > serverNow + SKEW_MS) throw new ApiError(422, "future", "This entry's time is in the future. Check your device's clock.");
      if (serverNow - it.capturedAt > rules.offlineMaxHours * 3_600_000) {
        throw new ApiError(422, "too_old", `Offline entries have to sync within ${rules.offlineMaxHours} hours.`);
      }
      if (lowerBound && it.capturedAt < lowerBound - SKEW_MS) {
        throw new ApiError(422, "before_offline", "This entry is timed before your device last went offline, so it can't be accepted as an offline entry.");
      }
      const at = new Date(it.capturedAt);
      const capturedNow = nowFor(c.var.team, c.var.user, at);

      if (it.kind === "milestone") {
        const id = await insertMilestone(db, c.var.team.id, userId, it.data, capturedNow.date, at, { clientId: it.clientId, offline: true });
        results.push({ clientId: it.clientId, status: "synced", id });
        continue;
      }

      let milestoneId = it.data.milestoneId ?? null;
      if (!milestoneId && it.data.milestoneClientId) {
        const m = await db
          .select({ id: schema.milestones.id })
          .from(schema.milestones)
          .where(and(eq(schema.milestones.userId, userId), eq(schema.milestones.clientId, it.data.milestoneClientId)))
          .get();
        if (!m) throw new ApiError(422, "milestone_not_synced", "The milestone this report belongs to didn't sync.");
        milestoneId = m.id;
      }
      await checkReport(db, c.var.team, userId, { date: it.data.date, milestoneId }, capturedNow);

      const id = newId();
      try {
        await db.insert(schema.reports).values({
          id,
          teamId: c.var.team.id,
          userId,
          milestoneId,
          reportDate: it.data.date,
          body: it.data.body,
          clientId: it.clientId,
          offline: true,
          createdAt: at,
        });
      } catch (e) {
        if (isUniqueViolation(e)) throw new ApiError(409, "duplicate", "You'd already reported on this for that day.");
        throw e;
      }
      await notifyTeam(db, c.var.team.id, userId, "report_submitted", { reportId: id, from: c.var.user.name, date: it.data.date, offline: true });
      results.push({ clientId: it.clientId, status: "synced", id });
    } catch (e) {
      if (e instanceof ApiError) results.push({ clientId: it.clientId, status: "rejected", code: e.code, reason: e.message });
      else throw e;
    }
  }
  return c.json({ results, serverTime: serverNow });
});
