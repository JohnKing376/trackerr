import { Hono } from "hono";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { localNow } from "@shared/dates";
import type { AppEnv, DB } from "../env";
import { schema } from "../db/client";
import { ApiError, body, notFound } from "../lib/http";
import { loadUser, requireUser, startSession } from "../middleware/auth";
import { notifyTeam } from "../services/notify";
import { createUser, email, meResponse, name, password } from "./auth";

async function findValidInvite(db: DB, token: string) {
  const row = await db
    .select({ invite: schema.invites, teamName: schema.teams.name, teamTz: schema.teams.timezone, teamDescription: schema.teams.description })
    .from(schema.invites)
    .innerJoin(schema.teams, eq(schema.teams.id, schema.invites.teamId))
    .where(eq(schema.invites.token, token))
    .get();
  if (!row) throw notFound("This invitation link isn't valid.");
  const { invite } = row;
  if (invite.revokedAt) throw new ApiError(410, "invite_revoked", "This invitation link has been turned off by the team admin.");
  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) throw new ApiError(410, "invite_expired", "This invitation link has expired.");
  if (invite.maxUses != null && invite.uses >= invite.maxUses) throw new ApiError(410, "invite_used_up", "This invitation link has been used the maximum number of times.");
  return row;
}

async function join(db: DB, inviteId: string, teamId: string, teamTz: string, userId: string, userName: string, at: Date) {
  const existing = await db
    .select({ role: schema.teamMembers.role })
    .from(schema.teamMembers)
    .where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, userId)))
    .get();
  if (existing) return false;
  await db.batch([
    db.insert(schema.teamMembers).values({ teamId, userId, role: "member", joinedOn: localNow(at, teamTz).date }),
    db.update(schema.invites).set({ uses: sql`${schema.invites.uses} + 1` }).where(eq(schema.invites.id, inviteId)),
  ]);
  await notifyTeam(db, teamId, userId, "member_joined", { userId, name: userName });
  return true;
}

export const invites = new Hono<AppEnv>()
  .get("/:token", async (c) => {
    const row = await findValidInvite(c.var.db, c.req.param("token"));
    const user = await loadUser(c);
    let alreadyMember = false;
    if (user) {
      alreadyMember = !!(await c.var.db
        .select({ r: schema.teamMembers.role })
        .from(schema.teamMembers)
        .where(and(eq(schema.teamMembers.teamId, row.invite.teamId), eq(schema.teamMembers.userId, user.id)))
        .get());
    }
    return c.json({
      team: { id: row.invite.teamId, name: row.teamName, description: row.teamDescription },
      signedInAs: user ? { name: user.name, email: user.email } : null,
      alreadyMember,
    });
  })
  .post("/:token/accept", requireUser, async (c) => {
    const row = await findValidInvite(c.var.db, c.req.param("token"));
    await join(c.var.db, row.invite.id, row.invite.teamId, row.teamTz, c.var.user.id, c.var.user.name, c.var.now);
    return c.json({ teamId: row.invite.teamId });
  })
  .post("/:token/signup", async (c) => {
    const row = await findValidInvite(c.var.db, c.req.param("token"));
    const input = await body(c, z.object({ name, email, password }));
    // Invite sign-ups are members: they can't create teams.
    const userId = await createUser(c, { ...input, canCreateTeams: false });
    await join(c.var.db, row.invite.id, row.invite.teamId, row.teamTz, userId, input.name, c.var.now);
    await startSession(c, userId);
    return c.json({ teamId: row.invite.teamId, ...(await meResponse(c, userId)) }, 201);
  });
