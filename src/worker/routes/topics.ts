import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { rules } from "@shared/config";
import { addDays, weekStart } from "@shared/dates";
import { isTopicWindowOpen, lockLabel, openTopicWeeks } from "@shared/reporting";
import type { AppEnv, DB } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { ApiError, body, conflict, forbidden, notFound } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { nowFor } from "../services/time";
import { ensureTopic } from "../services/topics";
import { notifyTeam, notifyUsers } from "../services/notify";
import { loadReportThreads } from "./feed";

type Topic = typeof schema.topics.$inferSelect;

/** Everything a page needs about one topic: host, notes, the viewer's note, whether it's still open. */
async function topicView(db: DB, topic: Topic, viewer: { id: string; role: "admin" | "member" }, now: ReturnType<typeof nowFor>) {
  const host = topic.hostId
    ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, topic.hostId)).get()
    : null;
  const noteIds = await db
    .select({ id: schema.reports.id })
    .from(schema.reports)
    .where(eq(schema.reports.topicId, topic.id))
    .orderBy(desc(schema.reports.createdAt));
  const notes = await loadReportThreads(db, viewer.id, noteIds.map((n) => n.id));
  const isOpen = isTopicWindowOpen(topic.weekStart, now, rules.graceHour);
  const isHost = topic.hostId === viewer.id;
  return {
    ...topic,
    hostName: host?.name ?? null,
    isHost,
    canEdit: isOpen && (isHost || viewer.role === "admin"),
    isOpen,
    locksAt: lockLabel(addDays(topic.weekStart, 6), rules.graceHour),
    weekEnd: addDays(topic.weekStart, 6),
    notes,
    myNote: notes.find((n) => n.userId === viewer.id) ?? null,
  };
}

async function teamTopic(c: { var: AppEnv["Variables"] }, id: string) {
  const t = await c.var.db
    .select()
    .from(schema.topics)
    .where(and(eq(schema.topics.id, id), eq(schema.topics.teamId, c.var.team.id)))
    .get();
  if (!t) throw notFound("Topic not found.");
  return t;
}

const viewer = (c: { var: AppEnv["Variables"] }) => ({ id: c.var.user.id, role: c.var.team.role });

export const topics = new Hono<AppEnv>()
  .use("/:teamId/topics", requireMember)
  .use("/:teamId/topics/*", requireMember)
  /** Topics you can still write in: this week's, and last week's until Monday 08:00. */
  .get("/:teamId/topics/current", async (c) => {
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const weeks = openTopicWeeks(now, rules.graceHour);
    const out = [];
    for (const w of weeks) {
      // Last week's topic is only shown if it existed; this week's is created on demand.
      const t =
        w === weekStart(now.date)
          ? await ensureTopic(c.var.db, c.var.team.id, w, c.var.now)
          : await c.var.db.select().from(schema.topics).where(and(eq(schema.topics.teamId, c.var.team.id), eq(schema.topics.weekStart, w))).get();
      if (t) out.push(await topicView(c.var.db, t, viewer(c), now));
    }
    return c.json({ now, topics: out.reverse() });
  })
  /** Past and present topics, newest first. */
  .get("/:teamId/topics", async (c) => {
    const rows = await c.var.db
      .select({
        t: schema.topics,
        hostName: schema.users.name,
        notes: sql<number>`(select count(*) from reports r where r.topic_id = ${schema.topics.id})`,
      })
      .from(schema.topics)
      .leftJoin(schema.users, eq(schema.users.id, schema.topics.hostId))
      .where(eq(schema.topics.teamId, c.var.team.id))
      .orderBy(desc(schema.topics.weekStart));
    return c.json(rows.map((r) => ({ ...r.t, hostName: r.hostName, notes: Number(r.notes) })));
  })
  .get("/:teamId/topics/:id", async (c) => {
    const t = await teamTopic(c, c.req.param("id"));
    return c.json(await topicView(c.var.db, t, viewer(c), nowFor(c.var.team, c.var.user, c.var.now)));
  })
  /** The host (or an admin) sets the week's topic. */
  .patch("/:teamId/topics/:id", async (c) => {
    const t = await teamTopic(c, c.req.param("id"));
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    if (t.hostId !== c.var.user.id && c.var.team.role !== "admin") throw forbidden("Only this week's host or an admin can set the topic.");
    if (!isTopicWindowOpen(t.weekStart, now, rules.graceHour)) throw new ApiError(423, "topic_closed", "This topic's week is over.");
    const input = await body(
      c,
      z.object({
        title: z.string().trim().min(3, "Give the topic a title.").max(120),
        prompt: z.string().trim().max(1000).nullable().optional(),
        link: z.string().trim().url("Enter a full link, starting with https://").max(500).nullable().optional(),
      }),
    );
    const first = !t.title;
    await c.var.db
      .update(schema.topics)
      .set({ title: input.title, prompt: input.prompt || null, link: input.link || null, setAt: c.var.now })
      .where(eq(schema.topics.id, t.id));
    if (first) await notifyTeam(c.var.db, c.var.team.id, c.var.user.id, "topic_set", { topicId: t.id, title: input.title, by: c.var.user.name });
    return c.json({ ok: true });
  })
  /** Admin hands this week's hosting to someone else. */
  .post("/:teamId/topics/:id/host", async (c) => {
    if (c.var.team.role !== "admin") throw forbidden("Only team admins can change the host.");
    const t = await teamTopic(c, c.req.param("id"));
    const { userId } = await body(c, z.object({ userId: z.string() }));
    const member = await c.var.db
      .select()
      .from(schema.teamMembers)
      .where(and(eq(schema.teamMembers.teamId, c.var.team.id), eq(schema.teamMembers.userId, userId)))
      .get();
    if (!member) throw notFound("That person isn't in this team.");
    await c.var.db.update(schema.topics).set({ hostId: userId }).where(eq(schema.topics.id, t.id));
    if (userId !== c.var.user.id) await notifyUsers(c.var.db, [userId], c.var.team.id, "topic_host", { topicId: t.id, weekStart: t.weekStart });
    return c.json({ ok: true });
  })
  /** Write or edit your note on a topic. Optional, but it counts toward your streak on the day you post it. */
  .put("/:teamId/topics/:id/note", async (c) => {
    const t = await teamTopic(c, c.req.param("id"));
    const now = nowFor(c.var.team, c.var.user, c.var.now);
    const { body: text } = await body(c, z.object({ body: z.string().trim().min(3, "Write a little about what you learned.").max(rules.reportMaxLength * 2) }));
    if (!t.title) throw conflict("The host hasn't set this week's topic yet.", "topic_not_set");
    if (!isTopicWindowOpen(t.weekStart, now, rules.graceHour)) throw new ApiError(423, "topic_closed", "Notes for this topic closed at 08:00 on Monday.");
    if (c.var.team.lockedWeek === weekStart(now.date)) {
      throw new ApiError(423, "locked_out", "You're locked out of reporting for the rest of this week. It resets on Monday.");
    }
    const existing = await c.var.db
      .select()
      .from(schema.reports)
      .where(and(eq(schema.reports.topicId, t.id), eq(schema.reports.userId, c.var.user.id)))
      .get();
    if (existing) {
      await c.var.db.update(schema.reports).set({ body: text, updatedAt: c.var.now }).where(eq(schema.reports.id, existing.id));
      return c.json({ id: existing.id, created: false });
    }
    const id = newId();
    await c.var.db.insert(schema.reports).values({
      id,
      teamId: c.var.team.id,
      userId: c.var.user.id,
      milestoneId: null,
      topicId: t.id,
      // The day it's first posted is the day it counts toward the streak.
      reportDate: now.date,
      body: text,
      createdAt: c.var.now,
    });
    await notifyTeam(c.var.db, c.var.team.id, c.var.user.id, "topic_note", { topicId: t.id, title: t.title, from: c.var.user.name });
    return c.json({ id, created: true }, 201);
  });

