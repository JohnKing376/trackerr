import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "./db/schema";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ENV: string;
  APP_URL: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
}

export type DB = DrizzleD1Database<typeof schema>;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  canCreateTeams: boolean;
  timezone: string | null;
}

export interface TeamContext {
  id: string;
  name: string;
  timezone: string;
  meetingLink: string | null;
  role: "admin" | "member";
  joinedOn: string;
  lockedWeek: string | null;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: DB;
    user: SessionUser;
    team: TeamContext;
    /** Request time. Overridable with the x-debug-now header in development only. */
    now: Date;
    /** Current session's contact history, for checking offline entries. */
    session: { id: string; gapStart: Date | null; lastSeenAt: Date | null };
  };
};
