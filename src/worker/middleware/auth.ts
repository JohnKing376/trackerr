import { and, eq, gt } from "drizzle-orm";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { newId, randomToken, sha256 } from "../lib/crypto";
import { forbidden, notFound, unauthorized } from "../lib/http";

const COOKIE = "trackerr_session";
const SESSION_DAYS = 30;

export async function startSession(c: Context<AppEnv>, userId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await c.var.db.insert(schema.sessions).values({ id: await sha256(token), userId, expiresAt, lastSeenAt: c.var.now ?? new Date() });
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: c.env.APP_ENV !== "development",
    sameSite: "Lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (token) await c.var.db.delete(schema.sessions).where(eq(schema.sessions.id, await sha256(token)));
  deleteCookie(c, COOKIE, { path: "/" });
}

const GAP_MS = 15 * 1000; // no contact for this long counts as a gap (the device may have been offline)
const TOUCH_MS = 5 * 1000; // don't write lastSeenAt more often than this

export async function loadUser(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const sessionId = await sha256(token);
  const row = await c.var.db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      canCreateTeams: schema.users.canCreateTeams,
      timezone: schema.users.timezone,
      lastSeenAt: schema.sessions.lastSeenAt,
      gapStart: schema.sessions.gapStart,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sessionId), gt(schema.sessions.expiresAt, new Date())))
    .get();
  if (!row) return null;

  // Track contact so offline entries can be checked against the last time this device was online.
  const now = c.var.now ?? new Date();
  const last = row.lastSeenAt?.getTime() ?? 0;
  let gapStart = row.gapStart;
  if (!last || now.getTime() - last > TOUCH_MS) {
    if (last && now.getTime() - last > GAP_MS) gapStart = row.lastSeenAt;
    await c.var.db.update(schema.sessions).set({ lastSeenAt: now, gapStart }).where(eq(schema.sessions.id, sessionId));
  }
  c.set("session", { id: sessionId, gapStart, lastSeenAt: row.lastSeenAt });

  const { lastSeenAt: _l, gapStart: _g, ...user } = row;
  return user;
}

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const user = await loadUser(c);
  if (!user) throw unauthorized();
  c.set("user", user);
  await next();
});

/** Loads :teamId and checks membership. Everything team-scoped goes through here. */
export const requireMember = createMiddleware<AppEnv>(async (c, next) => {
  const teamId = c.req.param("teamId");
  if (!teamId) throw notFound();
  const row = await c.var.db
    .select({
      id: schema.teams.id,
      name: schema.teams.name,
      timezone: schema.teams.timezone,
      meetingLink: schema.teams.meetingLink,
      role: schema.teamMembers.role,
      joinedOn: schema.teamMembers.joinedOn,
      lockedWeek: schema.teamMembers.lockedWeek,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.teams, eq(schema.teams.id, schema.teamMembers.teamId))
    .where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, c.var.user.id)))
    .get();
  // Same answer for "doesn't exist" and "not yours" so team ids don't leak.
  if (!row) throw notFound("Team not found.");
  c.set("team", row);
  await next();
});

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.team.role !== "admin") throw forbidden("Only team admins can do this.");
  await next();
});

export { newId };
