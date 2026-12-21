import { and, asc, desc, eq, lt } from "drizzle-orm";
import { nextHost } from "@shared/reporting";
import type { DB } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { notifyUsers } from "./notify";

/**
 * The team's topic for a week, created on first use. The host is the member
 * after last week's host, in join order, so everyone takes a turn.
 */
export async function ensureTopic(db: DB, teamId: string, weekStart: string, at: Date) {
  const existing = await db
    .select()
    .from(schema.topics)
    .where(and(eq(schema.topics.teamId, teamId), eq(schema.topics.weekStart, weekStart)))
    .get();
  if (existing) return existing;

  const members = await db
    .select({ userId: schema.teamMembers.userId })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.teamId, teamId))
    .orderBy(asc(schema.teamMembers.joinedOn), asc(schema.teamMembers.createdAt), asc(schema.teamMembers.userId));
  const previous = await db
    .select({ hostId: schema.topics.hostId })
    .from(schema.topics)
    .where(and(eq(schema.topics.teamId, teamId), lt(schema.topics.weekStart, weekStart)))
    .orderBy(desc(schema.topics.weekStart))
    .limit(1)
    .get();
  const hostId = nextHost(
    members.map((m) => m.userId),
    previous?.hostId ?? null,
  );

  // Unique (team, week) index: if two requests race, one insert is ignored.
  const inserted = await db
    .insert(schema.topics)
    .values({ id: newId(), teamId, weekStart, hostId, createdAt: at })
    .onConflictDoNothing()
    .returning();
  if (inserted.length && hostId) {
    await notifyUsers(db, [hostId], teamId, "topic_host", { topicId: inserted[0].id, weekStart });
  }
  return (
    inserted[0] ??
    (await db
      .select()
      .from(schema.topics)
      .where(and(eq(schema.topics.teamId, teamId), eq(schema.topics.weekStart, weekStart)))
      .get())!
  );
}
