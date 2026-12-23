import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { body } from "../lib/http";
import { requireMember } from "../middleware/auth";
import { cancelRequest, castVote, listRequests, markSeen } from "../services/deletion";

/** Team approval for deleting anything that includes locked reports. */
export const deletions = new Hono<AppEnv>()
  .use("/:teamId/deletion-requests", requireMember)
  .use("/:teamId/deletion-requests/*", requireMember)
  .get("/:teamId/deletion-requests", async (c) => c.json(await listRequests(c.var.db, c.var.team.id, c.var.user.id)))
  .post("/:teamId/deletion-requests/:id/vote", async (c) => {
    const { vote, note } = await body(c, z.object({ vote: z.enum(["approve", "reject"]), note: z.string().trim().max(500).optional() }));
    return c.json(await castVote(c.var.db, c.var.team.id, c.req.param("id"), c.var.user.id, vote, c.var.now, note));
  })
  .post("/:teamId/deletion-requests/:id/seen", async (c) => {
    await markSeen(c.var.db, c.var.team.id, c.req.param("id"), c.var.user.id, c.var.now);
    return c.json({ ok: true });
  })
  .post("/:teamId/deletion-requests/:id/cancel", async (c) => {
    await cancelRequest(c.var.db, c.var.team.id, c.req.param("id"), c.var.user.id, c.var.now);
    return c.json({ ok: true });
  });
