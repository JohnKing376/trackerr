import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { rules } from "@shared/config";
import { isValidTimeZone, localNow } from "@shared/dates";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { newId, randomToken } from "../lib/crypto";
import { appUrl, badRequest, body, forbidden, notFound } from "../lib/http";
import { requireAdmin, requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { teamMemberStats } from "../services/stats";
import { deletionCtx, requestDeletion } from "../services/deletion";

const timezone = z.string().refine(isValidTimeZone, "Unknown timezone.");
const meetingLink = z
  .string()
  .trim()
  .url("Enter a full link, starting with https://")
  .refine((u) => u.startsWith("https://"), "Use an https:// link.")
  .max(500)
  .nullable();

export const teams = new Hono<AppEnv>()
  .post("/", async (c) => {
    if (!c.var.user.canCreateTeams) {
      throw forbidden("Your account joined through an invitation, so it can't create teams.", "cannot_create_teams");
    }
    const input = await body(
      c,
      z.object({
        name: z.string().trim().min(2, "Give the team a name.").max(60),
        description: z.string().trim().max(280).optional(),
        timezone: timezone.optional(),
      }),
    );
    const id = newId();
    const tz = input.timezone ?? rules.defaultTimezone;
    await c.var.db.batch([
      c.var.db.insert(schema.teams).values({
        id,
        name: input.name,
        description: input.description || null,
        timezone: tz,
        createdBy: c.var.user.id,
      }),
      c.var.db.insert(schema.teamMembers).values({
        teamId: id,
        userId: c.var.user.id,
        role: "admin",
        joinedOn: localNow(c.var.now, tz).date,
      }),
    ]);
    return c.json({ id }, 201);
  })
  .get("/:teamId", requireMember, async (c) => {
    const team = await c.var.db.select().from(schema.teams).where(eq(schema.teams.id, c.var.team.id)).get();
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const members = await teamMemberStats(c.var.db, c.var.team.id, now);
    return c.json({
      team: { ...team, role: c.var.team.role },
      now,
      members: members.map(({ reportDays, ...m }) => m),
    });
  })
  .patch("/:teamId", requireMember, requireAdmin, async (c) => {
    const input = await body(
      c,
      z.object({
        name: z.string().trim().min(2).max(60).optional(),
        description: z.string().trim().max(280).nullable().optional(),
        timezone: timezone.optional(),
        meetingLink: meetingLink.optional(),
      }),
    );
    await c.var.db.update(schema.teams).set(input).where(eq(schema.teams.id, c.var.team.id));
    return c.json({ ok: true });
  })
  /** Admin deletes the whole team; members, invites, milestones, reports etc. cascade. */
  .delete("/:teamId", requireMember, requireAdmin, async (c) => {
    // The admin must type the team's exact name. Checked here too, not just in the UI.
    if ((c.req.query("confirm") ?? "").trim() !== c.var.team.name.trim()) {
      throw badRequest("Type the team's name exactly to confirm deleting it.", "confirm_mismatch");
    }
    await c.var.db.delete(schema.teams).where(eq(schema.teams.id, c.var.team.id));
    return c.json({ ok: true });
  })
  /** Wipes the caller's own milestones and entries (incl. free-form) in this team. */
  .delete("/:teamId/my-data", requireMember, async (c) => {
    const reason = c.req.query("reason")?.slice(0, 500);
    const out = await requestDeletion(c.var.db, deletionCtx(c), "reset", null, reason);
    return "requested" in out ? c.json(out, 202) : c.json(out, 200);
  })


  // ── Invitations (admin) ───────────────────────────────────────────
  .get("/:teamId/invites", requireMember, requireAdmin, async (c) => {
    const rows = await c.var.db
      .select()
      .from(schema.invites)
      .where(eq(schema.invites.teamId, c.var.team.id))
      .orderBy(desc(schema.invites.createdAt));
    const now = Date.now();
    return c.json(
      rows.map((r) => ({
        ...r,
        url: `${appUrl(c)}/invite/${r.token}`,
        status: r.revokedAt
          ? "revoked"
          : r.expiresAt && r.expiresAt.getTime() < now
            ? "expired"
            : r.maxUses != null && r.uses >= r.maxUses
              ? "used_up"
              : "active",
      })),
    );
  })
  .post("/:teamId/invites", requireMember, requireAdmin, async (c) => {
    const input = await body(
      c,
      z.object({
        label: z.string().trim().max(60).optional(),
        expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
        maxUses: z.number().int().min(1).max(1000).nullable().optional(),
      }),
    );
    const id = newId();
    const token = randomToken(18);
    await c.var.db.insert(schema.invites).values({
      id,
      teamId: c.var.team.id,
      token,
      label: input.label || null,
      createdBy: c.var.user.id,
      expiresAt: input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86_400_000) : null,
      maxUses: input.maxUses ?? null,
    });
    return c.json({ id, token, url: `${appUrl(c)}/invite/${token}` }, 201);
  })
  .delete("/:teamId/invites/:inviteId", requireMember, requireAdmin, async (c) => {
    const res = await c.var.db
      .update(schema.invites)
      .set({ revokedAt: new Date() })
      .where(and(eq(schema.invites.id, c.req.param("inviteId")), eq(schema.invites.teamId, c.var.team.id)))
      .returning({ id: schema.invites.id });
    if (!res.length) throw notFound("Invitation not found.");
    return c.json({ ok: true });
  })

  // ── Members (admin) ─────────────────────────────────────────────
  .delete("/:teamId/members/:userId/lockout", requireMember, requireAdmin, async (c) => {
    await c.var.db
      .update(schema.teamMembers)
      .set({ lockedWeek: null, lockReason: null })
      .where(and(eq(schema.teamMembers.teamId, c.var.team.id), eq(schema.teamMembers.userId, c.req.param("userId"))));
    return c.json({ ok: true });
  });