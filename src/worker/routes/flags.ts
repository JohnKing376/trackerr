import { Hono } from "hono";
import { alias } from "drizzle-orm/sqlite-core";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { weekStart } from "@shared/dates";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { body, conflict, notFound } from "../lib/http";
import { requireAdmin, requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { notifyUsers } from "../services/notify";

const flagger = alias(schema.users, "flagger");
const author = alias(schema.users, "author");

async function openFlag(c: { var: AppEnv["Variables"] }, id: string) {
  const f = await c.var.db
    .select()
    .from(schema.flags)
    .where(and(eq(schema.flags.id, id), eq(schema.flags.teamId, c.var.team.id)))
    .get();
  if (!f) throw notFound("Flag not found.");
  if (f.status !== "open") throw conflict("This flag has already been resolved.");
  return f;
}

export const flags = new Hono<AppEnv>()
  .use("/:teamId/flags", requireMember, requireAdmin)
  .use("/:teamId/flags/*", requireMember, requireAdmin)
  .get("/:teamId/flags", async (c) => {
    const status = c.req.query("status") === "resolved" ? "resolved" : "open";
    const rows = await c.var.db
      .select({
        flag: schema.flags,
        flaggedByName: flagger.name,
        report: schema.reports,
        authorName: author.name,
        milestoneName: schema.milestones.name,
      })
      .from(schema.flags)
      .innerJoin(schema.reports, eq(schema.reports.id, schema.flags.reportId))
      .innerJoin(flagger, eq(flagger.id, schema.flags.flaggedBy))
      .innerJoin(author, eq(author.id, schema.reports.userId))
      .leftJoin(schema.milestones, eq(schema.milestones.id, schema.reports.milestoneId))
      .where(eq(schema.flags.teamId, c.var.team.id))
      .orderBy(desc(schema.flags.createdAt));
    return c.json(rows.filter((r) => (status === "open" ? r.flag.status === "open" : r.flag.status !== "open")));
  })
  .post("/:teamId/flags/:id/dismiss", async (c) => {
    const f = await openFlag(c, c.req.param("id"));
    await c.var.db
      .update(schema.flags)
      .set({ status: "dismissed", resolvedBy: c.var.user.id, resolvedAt: new Date() })
      .where(eq(schema.flags.id, f.id));
    return c.json({ ok: true });
  })
  /** Confirm the flag and lock a member out of reporting until Monday. */
  .post("/:teamId/flags/:id/lockout", async (c) => {
    const f = await openFlag(c, c.req.param("id"));
    const { userId, note } = await body(c, z.object({ userId: z.string(), note: z.string().trim().max(300).optional() }));
    const member = await c.var.db
      .select()
      .from(schema.teamMembers)
      .where(and(eq(schema.teamMembers.teamId, c.var.team.id), eq(schema.teamMembers.userId, userId)))
      .get();
    if (!member) throw notFound("That person isn't in this team.");
    const week = weekStart(nowFor(c.var.team, c.var.user, c.var.now).date);
    await c.var.db.batch([
      c.var.db
        .update(schema.teamMembers)
        .set({ lockedWeek: week, lockReason: note || "Marked on behalf of another member." })
        .where(and(eq(schema.teamMembers.teamId, c.var.team.id), eq(schema.teamMembers.userId, userId))),
      c.var.db
        .update(schema.flags)
        .set({ status: "actioned", resolvedBy: c.var.user.id, resolvedAt: new Date(), lockedUserId: userId })
        .where(eq(schema.flags.id, f.id)),
    ]);
    await notifyUsers(c.var.db, [userId], c.var.team.id, "lockout_applied", { week, team: c.var.team.name, note: note ?? null });
    return c.json({ ok: true, week });
  });
