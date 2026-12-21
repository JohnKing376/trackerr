import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { AppEnv, Env } from "./env";
import { getDb } from "./db/client";
import { ApiError } from "./lib/http";
import { requireUser } from "./middleware/auth";
import { auth } from "./routes/auth";
import { invites } from "./routes/invites";
import { teams } from "./routes/teams";
import { milestones } from "./routes/milestones";
import { reports } from "./routes/reports";
import { feed } from "./routes/feed";
import { stats } from "./routes/stats";
import { review } from "./routes/review";
import { flags } from "./routes/flags";
import { me } from "./routes/me";
import { deletions } from "./routes/deletions";
import { topics } from "./routes/topics";
import { sync } from "./routes/sync";
import { ensureWeeklyTopics, failOverdueMilestones, sendEveningReminders } from "./services/jobs";

const api = new Hono<AppEnv>()
  .use("*", async (c, next) => {
    c.set("db", getDb(c.env.DB));
    const debugNow = c.env.APP_ENV === "development" ? c.req.header("x-debug-now") : undefined;
    c.set("now", debugNow ? new Date(debugNow) : new Date());
    await next();
  })
  .route("/auth", auth)
  .route("/invites", invites)
  .use("/teams/*", requireUser)
  .use("/teams", requireUser)
  .use("/me/*", requireUser)
  .use("/me", requireUser)
  .route("/teams", teams)
  .route("/teams", milestones)
  .route("/teams", reports)
  .route("/teams", feed)
  .route("/teams", stats)
  .route("/teams", review)
  .route("/teams", flags)
  .route("/teams", deletions)
  .route("/teams", topics)
  .route("/teams", sync)
  .route("/me", me)
  .get("/health", (c) => c.json({ ok: true }))
  // Development only: run the scheduled jobs at a given time.
  .post("/dev/cron", async (c) => {
    if (c.env.APP_ENV !== "development") return c.json({ error: { code: "not_found", message: "No such endpoint." } }, 404);
    const failed = await failOverdueMilestones(c.var.db, c.var.now);
    const reminders = await sendEveningReminders(c.var.db, c.env, c.var.now);
    return c.json({ failed, reminders });
  });

const app = new Hono<AppEnv>()
  .use("/api/*", secureHeaders())
  .route("/api", api)
  .all("/api/*", (c) => c.json({ error: { code: "not_found", message: "No such endpoint." } }, 404))
  .onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    console.error(err);
    return c.json({ error: { code: "server_error", message: "Something went wrong on our side. Please try again." } }, 500);
  });

export type ApiType = typeof api;

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const db = getDb(env.DB);
    ctx.waitUntil(
      (async () => {
        await ensureWeeklyTopics(db);
        const failed = await failOverdueMilestones(db);
        const reminders = await sendEveningReminders(db, env);
        console.log(JSON.stringify({ job: "cron", failed, reminders }));
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
