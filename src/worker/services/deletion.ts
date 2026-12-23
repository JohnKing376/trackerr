import { and, eq, inArray } from "drizzle-orm";
import { rules } from "@shared/config";
import { addDays, localNow, type LocalNow } from "@shared/dates";
import { isMilestoneActiveOn, isWindowClosed } from "@shared/reporting";
import type { AppEnv, DB } from "../env";
import { nowFor, reportingTimezone } from "./time";
import { schema } from "../db/client";
import { newId } from "../lib/crypto";
import { ApiError, conflict, forbidden, notFound } from "../lib/http";
import { notifyUsers } from "./notify";

export type DeletionKind = "report" | "milestone" | "reset";

interface Plan {
  lockedReports: number;
  skippedDays: number;
  summary: { title: string; detail?: string; lockedReports: number; skippedDays?: number };
}

type MilestoneRow = typeof schema.milestones.$inferSelect;

/**
 * Locked weekdays on which the milestone was active but got no report.
 * Deleting the milestone would hide these misses, so they count as history too.
 * Days before the milestone was created don't count (a backdated start date isn't a miss).
 */
function skippedLockedDays(m: MilestoneRow, reported: Set<string>, now: LocalNow, timeZone: string): number {
  const created = localNow(m.createdAt, timeZone).date;
  const from = m.startDate > created ? m.startDate : created;
  let n = 0;
  for (let d = from; d <= now.date; d = addDays(d, 1)) {
    if (!isWindowClosed(d, now, rules.graceHour)) continue; // weekends and still-open days
    if (!isMilestoneActiveOn(m, d)) continue;
    if (!reported.has(d)) n++;
  }
  return n;
}

/** Work out what a deletion would remove and how many locked reports it touches. */
async function plan(db: DB, teamId: string, userId: string, now: LocalNow, timeZone: string, kind: DeletionKind, targetId: string | null): Promise<Plan> {
  const closed = (days: string[]) => days.filter((d) => isWindowClosed(d, now, rules.graceHour)).length;

  if (kind === "report") {
    const r = await db
      .select({ r: schema.reports, milestoneName: schema.milestones.name, topicTitle: schema.topics.title })
      .from(schema.reports)
      .leftJoin(schema.milestones, eq(schema.milestones.id, schema.reports.milestoneId))
      .leftJoin(schema.topics, eq(schema.topics.id, schema.reports.topicId))
      .where(and(eq(schema.reports.id, targetId!), eq(schema.reports.teamId, teamId)))
      .get();
    if (!r) throw notFound("Entry not found.");
    if (r.r.userId !== userId) throw forbidden("You can only delete your own entries.", "not_owner");
    const locked = closed([r.r.reportDate]);
    return {
      lockedReports: locked,
      skippedDays: 0,
      summary: { title: r.milestoneName ?? (r.topicTitle ? `Topic note: ${r.topicTitle}` : "Free-form update"), detail: `${r.r.reportDate}: ${r.r.body.slice(0, 160)}`, lockedReports: locked },
    };
  }

  if (kind === "milestone") {
    const m = await db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.id, targetId!), eq(schema.milestones.teamId, teamId)))
      .get();
    if (!m) throw notFound("Milestone not found.");
    if (m.userId !== userId) throw forbidden("Only the owner can delete this milestone.", "not_owner");
    const rs = await db.select({ d: schema.reports.reportDate }).from(schema.reports).where(eq(schema.reports.milestoneId, m.id));
    const locked = closed(rs.map((x) => x.d));
    const skipped = skippedLockedDays(m, new Set(rs.map((x) => x.d)), now, timeZone);
    return {
      lockedReports: locked,
      skippedDays: skipped,
      summary: { title: m.name, detail: `Milestone with ${rs.length} reports`, lockedReports: locked, skippedDays: skipped },
    };
  }

  const rs = await db
    .select({ d: schema.reports.reportDate, milestoneId: schema.reports.milestoneId })
    .from(schema.reports)
    .where(and(eq(schema.reports.teamId, teamId), eq(schema.reports.userId, userId)));
  const ms = await db
    .select()
    .from(schema.milestones)
    .where(and(eq(schema.milestones.teamId, teamId), eq(schema.milestones.userId, userId)));
  const locked = closed(rs.map((x) => x.d));
  const skipped = ms.reduce(
    (n, m) => n + skippedLockedDays(m, new Set(rs.filter((r) => r.milestoneId === m.id).map((r) => r.d)), now, timeZone),
    0,
  );
  return {
    lockedReports: locked,
    skippedDays: skipped,
    summary: { title: "All of their milestones and entries", detail: `${ms.length} milestones, ${rs.length} reports`, lockedReports: locked, skippedDays: skipped },
  };
}

/** Actually delete. Reactions, questions and flags go with the reports (FK cascade). */
async function execute(db: DB, teamId: string, userId: string, kind: DeletionKind, targetId: string | null) {
  if (kind === "report") {
    await db.delete(schema.reports).where(and(eq(schema.reports.id, targetId!), eq(schema.reports.teamId, teamId), eq(schema.reports.userId, userId)));
  } else if (kind === "milestone") {
    await db
      .delete(schema.milestones)
      .where(and(eq(schema.milestones.id, targetId!), eq(schema.milestones.teamId, teamId), eq(schema.milestones.userId, userId)));
  } else {
    await db.batch([
      db.delete(schema.reports).where(and(eq(schema.reports.teamId, teamId), eq(schema.reports.userId, userId))),
      db.delete(schema.milestones).where(and(eq(schema.milestones.teamId, teamId), eq(schema.milestones.userId, userId))),
    ]);
  }
}

export type DeletionOutcome = { deleted: true } | { requested: true; requestId: string; approvers: number };

/**
 * Every deletion is a request that every other team member has to approve,
 * with a reason from the requester. The data stays visible until then.
 * Only a team of one deletes straight away.
 */
export async function requestDeletion(
  db: DB,
  ctx: { teamId: string; userId: string; userName: string; now: LocalNow; timeZone: string; at: Date },
  kind: DeletionKind,
  targetId: string | null,
  reason?: string,
): Promise<DeletionOutcome> {
  const p = await plan(db, ctx.teamId, ctx.userId, ctx.now, ctx.timeZone, kind, targetId);
  const others = await db
    .select({ id: schema.teamMembers.userId })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.teamId, ctx.teamId));
  const approvers = others.map((o) => o.id).filter((id) => id !== ctx.userId);

  // Nobody else to ask: delete straight away.
  if (approvers.length === 0) {
    await execute(db, ctx.teamId, ctx.userId, kind, targetId);
    return { deleted: true };
  }
  if (!reason || reason.trim().length < 5) {
    throw new ApiError(422, "reason_required", "Tell your team why you want to delete this (at least 5 characters).");
  }

  const existing = await db
    .select({ id: schema.deletionRequests.id, kind: schema.deletionRequests.kind, targetId: schema.deletionRequests.targetId })
    .from(schema.deletionRequests)
    .where(
      and(
        eq(schema.deletionRequests.teamId, ctx.teamId),
        eq(schema.deletionRequests.requestedBy, ctx.userId),
        eq(schema.deletionRequests.status, "pending"),
      ),
    );
  if (existing.some((e) => e.kind === kind && e.targetId === targetId)) {
    throw conflict("You've already asked your team to approve this. Check Team activity for its status.", "already_requested");
  }

  const id = newId();
  await db.batch([
    db.insert(schema.deletionRequests).values({
      id,
      teamId: ctx.teamId,
      requestedBy: ctx.userId,
      kind,
      targetId,
      summary: p.summary,
      reason: reason.trim(),
      createdAt: ctx.at,
    }),
    db.insert(schema.deletionVotes).values(approvers.map((u) => ({ requestId: id, userId: u }))),
  ]);
  await notifyUsers(db, approvers, ctx.teamId, "deletion_requested", {
    requestId: id,
    from: ctx.userName,
    kind,
    title: p.summary.title,
  });
  return { requested: true, requestId: id, approvers: approvers.length };
}

/** Record a vote. One reject closes the request; the last approval runs the deletion. */
export async function castVote(db: DB, teamId: string, requestId: string, userId: string, vote: "approve" | "reject", at: Date, note?: string) {
  const req = await db
    .select()
    .from(schema.deletionRequests)
    .where(and(eq(schema.deletionRequests.id, requestId), eq(schema.deletionRequests.teamId, teamId)))
    .get();
  if (!req) throw notFound("Request not found.");
  if (req.status !== "pending") throw conflict("This request has already been decided.");
  const mine = await db
    .select()
    .from(schema.deletionVotes)
    .where(and(eq(schema.deletionVotes.requestId, requestId), eq(schema.deletionVotes.userId, userId)))
    .get();
  if (!mine) throw forbidden("You're not one of the people asked to approve this.");

  await db
    .update(schema.deletionVotes)
    .set({ vote, votedAt: at, note: note?.trim() || null })
    .where(and(eq(schema.deletionVotes.requestId, requestId), eq(schema.deletionVotes.userId, userId)));

  const title = req.summary.title;
  if (vote === "reject") {
    const closed = await db
      .update(schema.deletionRequests)
      .set({ status: "rejected", resolvedAt: at })
      .where(and(eq(schema.deletionRequests.id, requestId), eq(schema.deletionRequests.status, "pending")))
      .returning({ id: schema.deletionRequests.id });
    if (closed.length) await notifyUsers(db, [req.requestedBy], teamId, "deletion_rejected", { requestId, title, note: note?.trim() || null });
    return { status: "rejected" as const };
  }

  const votes = await db.select({ vote: schema.deletionVotes.vote }).from(schema.deletionVotes).where(eq(schema.deletionVotes.requestId, requestId));
  if (votes.every((v) => v.vote === "approve")) {
    // Conditional update so two final approvals at once can't both run it.
    const won = await db
      .update(schema.deletionRequests)
      .set({ status: "approved", resolvedAt: at })
      .where(and(eq(schema.deletionRequests.id, requestId), eq(schema.deletionRequests.status, "pending")))
      .returning({ id: schema.deletionRequests.id });
    if (won.length) {
      await execute(db, teamId, req.requestedBy, req.kind, req.targetId);
      await notifyUsers(db, [req.requestedBy], teamId, "deletion_approved", { requestId, title });
    }
    return { status: "approved" as const };
  }
  return { status: "pending" as const };
}

export async function cancelRequest(db: DB, teamId: string, requestId: string, userId: string, at: Date) {
  const res = await db
    .update(schema.deletionRequests)
    .set({ status: "cancelled", resolvedAt: at, seenAt: at })
    .where(
      and(
        eq(schema.deletionRequests.id, requestId),
        eq(schema.deletionRequests.teamId, teamId),
        eq(schema.deletionRequests.requestedBy, userId),
        eq(schema.deletionRequests.status, "pending"),
      ),
    )
    .returning({ id: schema.deletionRequests.id });
  if (!res.length) throw notFound("No pending request of yours with that id.");
}

/** Pending requests in a team, with everyone's votes, plus the viewer's recent decided ones. */
export async function listRequests(db: DB, teamId: string, viewerId: string) {
  const rows = await db
    .select({ r: schema.deletionRequests, requesterName: schema.users.name })
    .from(schema.deletionRequests)
    .innerJoin(schema.users, eq(schema.users.id, schema.deletionRequests.requestedBy))
    .where(eq(schema.deletionRequests.teamId, teamId));
  const weekAgo = Date.now() - 7 * 86_400_000;
  // Pending requests for everyone; a decided one only for its requester, until they've seen the outcome.
  const visible = rows.filter(
    (x) => x.r.status === "pending" || (x.r.requestedBy === viewerId && !x.r.seenAt && x.r.resolvedAt && x.r.resolvedAt.getTime() > weekAgo),
  );
  if (!visible.length) return [];
  const votes = await db
    .select({ v: schema.deletionVotes, name: schema.users.name })
    .from(schema.deletionVotes)
    .innerJoin(schema.users, eq(schema.users.id, schema.deletionVotes.userId))
    .where(inArray(schema.deletionVotes.requestId, visible.map((x) => x.r.id)));
  return visible
    .sort((a, b) => b.r.createdAt.getTime() - a.r.createdAt.getTime())
    .map(({ r, requesterName }) => {
      const vs = votes.filter((v) => v.v.requestId === r.id);
      return {
        id: r.id,
        kind: r.kind,
        targetId: r.targetId,
        status: r.status,
        summary: r.summary,
        reason: r.reason,
        requestedBy: r.requestedBy,
        requesterName,
        isMine: r.requestedBy === viewerId,
        createdAt: r.createdAt,
        myVote: vs.find((v) => v.v.userId === viewerId)?.v.vote ?? null,
        approved: vs.filter((v) => v.v.vote === "approve").length,
        total: vs.length,
        votes: vs.map((v) => ({ userId: v.v.userId, name: v.name, vote: v.v.vote, note: v.v.note })),
      };
    });
}

/** Shared context for deletions that may need team approval. */
export function deletionCtx(c: { var: AppEnv["Variables"] }) {
  return {
    teamId: c.var.team.id,
    userId: c.var.user.id,
    userName: c.var.user.name,
    now: nowFor(c.var.team, c.var.user, c.var.now),
    timeZone: reportingTimezone(c.var.team, c.var.user),
    at: c.var.now,
  };
}

/** The requester has seen how their request ended; stop listing it. */
export async function markSeen(db: DB, teamId: string, requestId: string, userId: string, at: Date) {
  await db
    .update(schema.deletionRequests)
    .set({ seenAt: at })
    .where(
      and(
        eq(schema.deletionRequests.id, requestId),
        eq(schema.deletionRequests.teamId, teamId),
        eq(schema.deletionRequests.requestedBy, userId),
      ),
    );
}
