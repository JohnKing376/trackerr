import { Hono } from "hono";
import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import { isValidDay } from "@shared/dates";
import type { AppEnv, DB } from "../env";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { badRequest, body, conflict, forbidden, notFound } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { notifyAdmins, notifyUsers } from "../services/notify";

export const REACTIONS = ["celebrate", "support", "like"] as const;

/** Reports with author, milestone, reactions and question threads, in the order of `ids`. */
export async function loadReportThreads(db: DB, viewerId: string, ids: string[]) {
  if (!ids.length) return [];
  const [rows, reacts, comms] = await Promise.all([
    db
      .select({
        r: schema.reports,
        authorName: schema.users.name,
        milestoneName: schema.milestones.name,
        milestoneStatus: schema.milestones.status,
        topicTitle: schema.topics.title,
      })
      .from(schema.reports)
      .innerJoin(schema.users, eq(schema.users.id, schema.reports.userId))
      .leftJoin(schema.milestones, eq(schema.milestones.id, schema.reports.milestoneId))
      .leftJoin(schema.topics, eq(schema.topics.id, schema.reports.topicId))
      .where(inArray(schema.reports.id, ids)),
    db.select().from(schema.reactions).where(inArray(schema.reactions.reportId, ids)),
    db
      .select({ c: schema.comments, authorName: schema.users.name })
      .from(schema.comments)
      .innerJoin(schema.users, eq(schema.users.id, schema.comments.userId))
      .where(inArray(schema.comments.reportId, ids))
      .orderBy(asc(schema.comments.createdAt)),
  ]);
  const byId = new Map(rows.map((r) => [r.r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .map(({ r, authorName, milestoneName, milestoneStatus, topicTitle }) => {
      const mine = reacts.filter((x) => x.reportId === r.id);
      const threadComments = comms.filter((x) => x.c.reportId === r.id);
      const questions = threadComments
        .filter((x) => !x.c.parentId)
        .map((q) => ({
          id: q.c.id,
          userId: q.c.userId,
          authorName: q.authorName,
          body: q.c.body,
          createdAt: q.c.createdAt,
          replies: threadComments
            .filter((x) => x.c.parentId === q.c.id)
            .map((rp) => ({ id: rp.c.id, userId: rp.c.userId, authorName: rp.authorName, body: rp.c.body, createdAt: rp.c.createdAt })),
        }));
      return {
        ...r,
        authorName,
        milestoneName,
        milestoneStatus,
        topicTitle,
        reactions: Object.fromEntries(
          REACTIONS.map((k) => [
            k,
            { count: mine.filter((x) => x.kind === k).length, mine: mine.some((x) => x.kind === k && x.userId === viewerId) },
          ]),
        ) as Record<(typeof REACTIONS)[number], { count: number; mine: boolean }>,
        questions,
      };
    });
}

async function teamReport(db: DB, teamId: string, reportId: string) {
  const r = await db
    .select()
    .from(schema.reports)
    .where(and(eq(schema.reports.id, reportId), eq(schema.reports.teamId, teamId)))
    .get();
  if (!r) throw notFound("Report not found.");
  return r;
}

export const feed = new Hono<AppEnv>()
  .use("/:teamId/feed", requireMember)
  .use("/:teamId/reports/:reportId/*", requireMember)
  .get("/:teamId/feed", async (c) => {
    const member = c.req.query("member");
    const milestone = c.req.query("milestone");
    const date = c.req.query("date");
    const before = c.req.query("before");
    const limit = Math.min(Number(c.req.query("limit") ?? 20) || 20, 50);
    if (date && !isValidDay(date)) throw badRequest("Invalid date filter.");

    const rc = [eq(schema.reports.teamId, c.var.team.id)];
    if (member) rc.push(eq(schema.reports.userId, member));
    if (milestone) rc.push(eq(schema.reports.milestoneId, milestone));
    if (date) rc.push(eq(schema.reports.reportDate, date));
    if (before) rc.push(lt(schema.reports.createdAt, new Date(Number(before))));
    const reportIds = await c.var.db
      .select({ id: schema.reports.id, createdAt: schema.reports.createdAt })
      .from(schema.reports)
      .where(and(...rc))
      .orderBy(desc(schema.reports.createdAt))
      .limit(limit);

    // Milestone events (extended / completed / failed) — skipped when filtering by date.
    let events: { id: string; createdAt: Date; kind: string; data: unknown; userId: string; authorName: string; milestoneId: string; milestoneName: string }[] = [];
    if (!date) {
      const ec = [eq(schema.milestoneEvents.teamId, c.var.team.id), inArray(schema.milestoneEvents.kind, ["extended", "completed", "failed"])];
      if (member) ec.push(eq(schema.milestoneEvents.userId, member));
      if (milestone) ec.push(eq(schema.milestoneEvents.milestoneId, milestone));
      if (before) ec.push(lt(schema.milestoneEvents.createdAt, new Date(Number(before))));
      events = await c.var.db
        .select({
          id: schema.milestoneEvents.id,
          createdAt: schema.milestoneEvents.createdAt,
          kind: schema.milestoneEvents.kind,
          data: schema.milestoneEvents.data,
          userId: schema.milestoneEvents.userId,
          authorName: schema.users.name,
          milestoneId: schema.milestoneEvents.milestoneId,
          milestoneName: schema.milestones.name,
        })
        .from(schema.milestoneEvents)
        .innerJoin(schema.users, eq(schema.users.id, schema.milestoneEvents.userId))
        .innerJoin(schema.milestones, eq(schema.milestones.id, schema.milestoneEvents.milestoneId))
        .where(and(...ec))
        .orderBy(desc(schema.milestoneEvents.createdAt))
        .limit(limit);
    }

    const merged = [
      ...reportIds.map((r) => ({ type: "report" as const, id: r.id, t: r.createdAt.getTime() })),
      ...events.map((e) => ({ type: "event" as const, id: e.id, t: e.createdAt.getTime() })),
    ]
      .sort((a, b) => b.t - a.t)
      .slice(0, limit);

    const threads = await loadReportThreads(c.var.db, c.var.user.id, merged.filter((m) => m.type === "report").map((m) => m.id));
    const tMap = new Map(threads.map((t) => [t.id, t]));
    const eMap = new Map(events.map((e) => [e.id, e]));
    const items = merged.map((m) =>
      m.type === "report" ? { type: "report" as const, report: tMap.get(m.id)! } : { type: "event" as const, event: eMap.get(m.id)! },
    );
    const nextCursor = merged.length === limit ? String(merged[merged.length - 1].t) : null;
    return c.json({ items, nextCursor });
  })
  .post("/:teamId/reports/:reportId/reactions", async (c) => {
    const { kind } = await body(c, z.object({ kind: z.enum(REACTIONS) }));
    const r = await teamReport(c.var.db, c.var.team.id, c.req.param("reportId"));
    const key = and(
      eq(schema.reactions.reportId, r.id),
      eq(schema.reactions.userId, c.var.user.id),
      eq(schema.reactions.kind, kind),
    );
    const existing = await c.var.db.select().from(schema.reactions).where(key).get();
    if (existing) {
      await c.var.db.delete(schema.reactions).where(key);
      return c.json({ reacted: false });
    }
    await c.var.db.insert(schema.reactions).values({ reportId: r.id, userId: c.var.user.id, kind, createdAt: c.var.now });
    if (r.userId !== c.var.user.id) {
      await notifyUsers(c.var.db, [r.userId], c.var.team.id, "reaction", {
        reportId: r.id,
        kind,
        from: c.var.user.name,
        date: r.reportDate,
      });
    }
    return c.json({ reacted: true });
  })
  .post("/:teamId/reports/:reportId/comments", async (c) => {
    const input = await body(
      c,
      z.object({ body: z.string().trim().min(1, "Write something first.").max(1000), parentId: z.string().nullable().optional() }),
    );
    const r = await teamReport(c.var.db, c.var.team.id, c.req.param("reportId"));
    let parentAuthor: string | null = null;
    if (input.parentId) {
      const parent = await c.var.db
        .select()
        .from(schema.comments)
        .where(and(eq(schema.comments.id, input.parentId), eq(schema.comments.reportId, r.id)))
        .get();
      if (!parent || parent.parentId) throw badRequest("You can only reply to a question.");
      parentAuthor = parent.userId;
    }
    const id = newId();
    await c.var.db.insert(schema.comments).values({ id, reportId: r.id, userId: c.var.user.id, parentId: input.parentId ?? null, body: input.body, createdAt: c.var.now });
    const notify = new Set<string>();
    if (r.userId !== c.var.user.id) notify.add(r.userId);
    if (parentAuthor && parentAuthor !== c.var.user.id) notify.add(parentAuthor);
    await notifyUsers(c.var.db, [...notify], c.var.team.id, input.parentId ? "reply" : "question", {
      reportId: r.id,
      from: c.var.user.name,
      preview: input.body.slice(0, 120),
    });
    return c.json({ id }, 201);
  })
  .post("/:teamId/reports/:reportId/flag", async (c) => {
    const { reason } = await body(c, z.object({ reason: z.string().trim().min(5, "Explain briefly why this looks wrong.").max(500) }));
    const r = await teamReport(c.var.db, c.var.team.id, c.req.param("reportId"));
    if (r.userId === c.var.user.id) throw forbidden("You can't flag your own report.");
    const open = await c.var.db
      .select({ id: schema.flags.id })
      .from(schema.flags)
      .where(and(eq(schema.flags.reportId, r.id), eq(schema.flags.flaggedBy, c.var.user.id), eq(schema.flags.status, "open")))
      .get();
    if (open) throw conflict("You've already flagged this report.");
    await c.var.db.insert(schema.flags).values({ id: newId(), teamId: c.var.team.id, reportId: r.id, flaggedBy: c.var.user.id, reason, createdAt: c.var.now });
    await notifyAdmins(c.var.db, c.var.team.id, "report_flagged", { reportId: r.id, by: c.var.user.name });
    return c.json({ ok: true }, 201);
  });
