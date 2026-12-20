import { Hono } from "hono";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { rules } from "@shared/config";
import { isValidTimeZone, localNow } from "@shared/dates";
import type { AppEnv } from "../env";
import { schema } from "../db/client";
import { body } from "../lib/http";
import { meResponse } from "./auth";
import { activityGraph } from "../services/stats";
import { whatsappConfigured } from "../services/whatsapp";
import { emailConfigured } from "../services/email";

export const me = new Hono<AppEnv>()
  .patch("/", async (c) => {
    const input = await body(
      c,
      z.object({
        name: z.string().trim().min(1).max(80).optional(),
        timezone: z.string().refine(isValidTimeZone, "Unknown timezone.").nullable().optional(),
        whatsappNumber: z
          .string()
          .trim()
          .regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +2348012345678.")
          .nullable()
          .optional(),
        whatsappOptIn: z.boolean().optional(),
        theme: z.enum(["system", "light", "dark"]).optional(),
        notifyInApp: z.boolean().optional(),
      }),
    );
    await c.var.db.update(schema.users).set(input).where(eq(schema.users.id, c.var.user.id));
    return c.json(await meResponse(c, c.var.user.id));
  })
  .get("/graph", async (c) => {
    const tz = c.var.user.timezone ?? rules.defaultTimezone;
    return c.json(await activityGraph(c.var.db, c.var.user.id, localNow(c.var.now, tz).date, "all", null));
  })
  .get("/integrations", (c) =>
    c.json({ whatsapp: whatsappConfigured(c.env), email: emailConfigured(c.env), reminderHour: rules.reminderHour }),
  )
  .get("/notifications", async (c) => {
    const rows = await c.var.db
      .select({ n: schema.notifications, teamName: schema.teams.name })
      .from(schema.notifications)
      .leftJoin(schema.teams, eq(schema.teams.id, schema.notifications.teamId))
      .where(eq(schema.notifications.userId, c.var.user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(50);
    return c.json(rows.map((r) => ({ ...r.n, teamName: r.teamName })));
  })
  .post("/notifications/read-all", async (c) => {
    await c.var.db
      .update(schema.notifications)
      .set({ readAt: new Date() })
      .where(and(eq(schema.notifications.userId, c.var.user.id), isNull(schema.notifications.readAt)));
    return c.json({ ok: true });
  });
