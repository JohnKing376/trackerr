import { and, eq, inArray, ne } from "drizzle-orm";
import type { DB } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";

type Kind = (typeof schema.notifications.$inferInsert)["kind"];

export async function notifyUsers(db: DB, userIds: string[], teamId: string | null, kind: Kind, data: Record<string, unknown>) {
  if (!userIds.length) return;
  const wanting = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(inArray(schema.users.id, userIds), eq(schema.users.notifyInApp, true)));
  if (!wanting.length) return;
  await db.insert(schema.notifications).values(wanting.map((u) => ({ id: newId(), userId: u.id, teamId, kind, data })));
}

/** Everyone in the team except `exceptUserId`. */
export async function notifyTeam(db: DB, teamId: string, exceptUserId: string | null, kind: Kind, data: Record<string, unknown>) {
  const members = await db
    .select({ id: schema.teamMembers.userId })
    .from(schema.teamMembers)
    .where(
      exceptUserId
        ? and(eq(schema.teamMembers.teamId, teamId), ne(schema.teamMembers.userId, exceptUserId))
        : eq(schema.teamMembers.teamId, teamId),
    );
  await notifyUsers(db, members.map((m) => m.id), teamId, kind, data);
}

export async function notifyAdmins(db: DB, teamId: string, kind: Kind, data: Record<string, unknown>) {
  const admins = await db
    .select({ id: schema.teamMembers.userId })
    .from(schema.teamMembers)
    .where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.role, "admin")));
  await notifyUsers(db, admins.map((a) => a.id), teamId, kind, data);
}
