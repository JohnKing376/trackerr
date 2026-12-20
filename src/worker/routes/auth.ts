import { Hono } from "hono";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { rules } from "@shared/config";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { hashPassword, newId, randomToken, sha256, verifyPassword } from "../lib/crypto";
import { ApiError, appUrl, badRequest, body, conflict, forbidden, unauthorized } from "../lib/http";
import { endSession, loadUser, requireUser, startSession } from "../middleware/auth";
import { sendPasswordResetEmail, emailConfigured } from "../services/email";

export const email = z.string().trim().toLowerCase().email("Enter a valid email address.");
export const password = z.string().min(8, "Use at least 8 characters.").max(200);
export const name = z.string().trim().min(1, "Enter your name.").max(80);

export async function createUser(
  c: { var: { db: AppEnv["Variables"]["db"] } },
  input: { name: string; email: string; password: string; canCreateTeams: boolean },
) {
  const existing = await c.var.db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, input.email)).get();
  if (existing) throw conflict("An account with this email already exists. Log in instead.", "email_taken");
  const id = newId();
  await c.var.db.insert(schema.users).values({
    id,
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    canCreateTeams: input.canCreateTeams,
  });
  return id;
}

export async function meResponse(c: { var: { db: AppEnv["Variables"]["db"] } }, userId: string) {
  const user = await c.var.db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      canCreateTeams: schema.users.canCreateTeams,
      timezone: schema.users.timezone,
      whatsappNumber: schema.users.whatsappNumber,
      whatsappOptIn: schema.users.whatsappOptIn,
      theme: schema.users.theme,
      notifyInApp: schema.users.notifyInApp,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .get();
  const teams = await c.var.db
    .select({
      id: schema.teams.id,
      name: schema.teams.name,
      description: schema.teams.description,
      timezone: schema.teams.timezone,
      role: schema.teamMembers.role,
      joinedOn: schema.teamMembers.joinedOn,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.teams, eq(schema.teams.id, schema.teamMembers.teamId))
    .where(eq(schema.teamMembers.userId, userId))
    .orderBy(schema.teams.createdAt);
  const unread = await c.var.db
    .select({ n: sql<number>`count(*)` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)))
    .get();
  return { user, teams, unreadNotifications: Number(unread?.n ?? 0) };
}

export const auth = new Hono<AppEnv>()
  .post("/signup", async (c) => {
    const input = await body(c, z.object({ name, email, password }));
    if (rules.adminRegistration === "first-user") {
      const any = await c.var.db.select({ id: schema.users.id }).from(schema.users).limit(1).get();
      if (any) throw forbidden("Sign-up is closed. Ask a team admin for an invitation link.", "signup_closed");
    }
    const id = await createUser(c, { ...input, canCreateTeams: true });
    await startSession(c, id);
    return c.json(await meResponse(c, id), 201);
  })
  .post("/login", async (c) => {
    const input = await body(c, z.object({ email, password: z.string().min(1) }));
    const user = await c.var.db.select().from(schema.users).where(eq(schema.users.email, input.email)).get();
    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
    }
    await startSession(c, user.id);
    return c.json(await meResponse(c, user.id));
  })
  .post("/logout", async (c) => {
    await endSession(c);
    return c.json({ ok: true });
  })
  .get("/me", async (c) => {
    const user = await loadUser(c);
    if (!user) throw unauthorized();
    return c.json(await meResponse(c, user.id));
  })
  .get("/config", (c) =>
    c.json({ signupOpen: rules.adminRegistration === "open", passwordResetEmail: emailConfigured(c.env) }),
  )
  .post("/forgot-password", async (c) => {
    const input = await body(c, z.object({ email }));
    const devMode = c.env.APP_ENV === "development";
    if (!emailConfigured(c.env) && !devMode) {
      throw new ApiError(503, "email_not_configured", "Password reset emails aren't set up yet. Ask your team admin for help.");
    }
    const user = await c.var.db.select().from(schema.users).where(eq(schema.users.email, input.email)).get();
    let devResetUrl: string | undefined;
    if (user) {
      const token = randomToken();
      await c.var.db.insert(schema.passwordResets).values({
        id: await sha256(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      const url = `${appUrl(c)}/reset-password?token=${encodeURIComponent(token)}`;
      if (emailConfigured(c.env)) await sendPasswordResetEmail(c.env, user.email, user.name, url);
      else devResetUrl = url; // development only — never returned in production
    }
    // Same response whether or not the account exists.
    return c.json({ ok: true, devResetUrl });
  })
  .post("/reset-password", async (c) => {
    const input = await body(c, z.object({ token: z.string().min(10), password }));
    const row = await c.var.db
      .select()
      .from(schema.passwordResets)
      .where(
        and(
          eq(schema.passwordResets.id, await sha256(input.token)),
          isNull(schema.passwordResets.usedAt),
          gt(schema.passwordResets.expiresAt, new Date()),
        ),
      )
      .get();
    if (!row) throw badRequest("This reset link is invalid or has expired.", "invalid_token");
    await c.var.db.batch([
      c.var.db.update(schema.users).set({ passwordHash: await hashPassword(input.password) }).where(eq(schema.users.id, row.userId)),
      c.var.db.update(schema.passwordResets).set({ usedAt: new Date() }).where(eq(schema.passwordResets.id, row.id)),
      c.var.db.delete(schema.sessions).where(eq(schema.sessions.userId, row.userId)),
    ]);
    await startSession(c, row.userId);
    return c.json({ ok: true });
  })
  .post("/change-password", requireUser, async (c) => {
    const input = await body(c, z.object({ currentPassword: z.string().min(1), newPassword: password }));
    const user = await c.var.db.select().from(schema.users).where(eq(schema.users.id, c.var.user.id)).get();
    if (!user || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new ApiError(400, "invalid_credentials", "Current password is incorrect.");
    }
    await c.var.db.update(schema.users).set({ passwordHash: await hashPassword(input.newPassword) }).where(eq(schema.users.id, user.id));
    return c.json({ ok: true });
  });
