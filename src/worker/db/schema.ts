import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey();
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** Accounts created through /signup can create teams; invite sign-ups can't. */
  canCreateTeams: integer("can_create_teams", { mode: "boolean" }).notNull().default(false),
  timezone: text("timezone"),
  whatsappNumber: text("whatsapp_number"),
  whatsappOptIn: integer("whatsapp_opt_in", { mode: "boolean" }).notNull().default(false),
  theme: text("theme", { enum: ["system", "light", "dark"] }).notNull().default("system"),
  notifyInApp: integer("notify_in_app", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(), // SHA-256 of the cookie token
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    /** Last request from this session. */
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
    /** Start of the most recent gap in contact: offline entries must be captured after this. */
    gapStart: integer("gap_start", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const passwordResets = sqliteTable("password_resets", {
  id: id(), // SHA-256 of the token
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

export const teams = sqliteTable("teams", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  timezone: text("timezone").notNull().default("Africa/Lagos"),
  meetingLink: text("meeting_link"),
  createdBy: text("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
});

export const teamMembers = sqliteTable(
  "team_members",
  {
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["admin", "member"] }).notNull().default("member"),
    /** Local date the member joined (team timezone). Leaderboards count from here. */
    joinedOn: text("joined_on").notNull(),
    /** Monday of the week the member is locked out of reporting, if any. */
    lockedWeek: text("locked_week"),
    lockReason: text("lock_reason"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.userId] }), index("team_members_user_idx").on(t.userId)],
);

export const invites = sqliteTable(
  "invites",
  {
    id: id(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    label: text("label"),
    createdBy: text("created_by").notNull().references(() => users.id),
    /** Optional — admins choose; no default expiry is imposed. */
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    maxUses: integer("max_uses"),
    uses: integer("uses").notNull().default(0),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("invites_team_idx").on(t.teamId)],
);

export const milestones = sqliteTable(
  "milestones",
  {
    id: id(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    type: text("type", { enum: ["duration", "daily"] }).notNull(),
    startDate: text("start_date").notNull(),
    /** Current deadline (duration only). */
    endDate: text("end_date"),
    originalEndDate: text("original_end_date"),
    extendedAt: integer("extended_at", { mode: "timestamp_ms" }),
    status: text("status", { enum: ["active", "completed", "failed"] }).notNull().default("active"),
    completedOn: text("completed_on"),
    failedOn: text("failed_on"),
    /** Device-generated id for entries made offline, so retries can't duplicate. */
    clientId: text("client_id"),
    offline: integer("offline", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("milestones_team_user_idx").on(t.teamId, t.userId),
    index("milestones_status_idx").on(t.status),
    uniqueIndex("milestones_client_uq").on(t.userId, t.clientId).where(sql`client_id IS NOT NULL`),
  ],
);

export const milestoneEvents = sqliteTable(
  "milestone_events",
  {
    id: id(),
    milestoneId: text("milestone_id").notNull().references(() => milestones.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["created", "extended", "completed", "failed"] }).notNull(),
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("milestone_events_team_idx").on(t.teamId, t.createdAt)],
);

/** One shared topic per team per week. Hosting rotates through members. */
export const topics = sqliteTable(
  "topics",
  {
    id: id(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    /** Monday of the topic's week (team timezone). */
    weekStart: text("week_start").notNull(),
    hostId: text("host_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title"),
    prompt: text("prompt"),
    link: text("link"),
    setAt: integer("set_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("topics_team_week_uq").on(t.teamId, t.weekStart)],
);

export const reports = sqliteTable(
  "reports",
  {
    id: id(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Null for a free-form daily entry or a weekly topic note. */
    milestoneId: text("milestone_id").references(() => milestones.id, { onDelete: "cascade" }),
    /** Set for a weekly topic note. */
    topicId: text("topic_id").references(() => topics.id, { onDelete: "cascade" }),
    reportDate: text("report_date").notNull(),
    body: text("body").notNull(),
    /** Device-generated id for entries made offline, so retries can't duplicate. */
    clientId: text("client_id"),
    /** Written offline and synced later; createdAt is the capture time. */
    offline: integer("offline", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("reports_milestone_day_uq").on(t.milestoneId, t.reportDate).where(sql`milestone_id IS NOT NULL`),
    uniqueIndex("reports_freeform_day_uq")
      .on(t.teamId, t.userId, t.reportDate)
      .where(sql`milestone_id IS NULL AND topic_id IS NULL`),
    uniqueIndex("reports_topic_user_uq").on(t.topicId, t.userId).where(sql`topic_id IS NOT NULL`),
    index("reports_team_day_idx").on(t.teamId, t.reportDate),
    index("reports_user_idx").on(t.userId, t.teamId),
    uniqueIndex("reports_client_uq").on(t.userId, t.clientId).where(sql`client_id IS NOT NULL`),
  ],
);

export const reactions = sqliteTable(
  "reactions",
  {
    reportId: text("report_id").notNull().references(() => reports.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["celebrate", "support", "like"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.userId, t.kind] })],
);

export const comments = sqliteTable(
  "comments",
  {
    id: id(),
    reportId: text("report_id").notNull().references(() => reports.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Null for a question; set for a reply to a question. */
    parentId: text("parent_id"),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_report_idx").on(t.reportId)],
);

export const flags = sqliteTable(
  "flags",
  {
    id: id(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    reportId: text("report_id").notNull().references(() => reports.id, { onDelete: "cascade" }),
    flaggedBy: text("flagged_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    status: text("status", { enum: ["open", "dismissed", "actioned"] }).notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => users.id),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
    lockedUserId: text("locked_user_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("flags_team_status_idx").on(t.teamId, t.status)],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    teamId: text("team_id").references(() => teams.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: [
        "member_joined",
        "report_submitted",
        "reaction",
        "question",
        "reply",
        "milestone_extended",
        "milestone_failed",
        "milestone_completed",
        "report_flagged",
        "lockout_applied",
        "deletion_requested",
        "deletion_approved",
        "deletion_rejected",
        "topic_host",
        "topic_set",
        "topic_note",
      ],
    }).notNull(),
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

/** One row per member per team per reporting day — prevents duplicate reminders. */
export const reminderLog = sqliteTable(
  "reminder_log",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    reportDate: text("report_date").notNull(),
    status: text("status", { enum: ["sent", "failed", "skipped"] }).notNull(),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.teamId, t.reportDate] })],
);

/**
 * Deleting anything that includes a locked report needs every other team
 * member to approve first, so nobody can quietly erase a day they missed.
 */
export const deletionRequests = sqliteTable(
  "deletion_requests",
  {
    id: id(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    requestedBy: text("requested_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["report", "milestone", "reset"] }).notNull(),
    /** Report or milestone id; null for a reset of the requester's data. */
    targetId: text("target_id"),
    /** Snapshot shown to approvers, since the target may change or vanish. */
    summary: text("summary", { mode: "json" }).$type<{ title: string; detail?: string; lockedReports: number; skippedDays?: number }>().notNull(),
    reason: text("reason"),
    status: text("status", { enum: ["pending", "approved", "rejected", "cancelled"] }).notNull().default("pending"),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
    /** When the requester saw the outcome; after that it's no longer listed. */
    seenAt: integer("seen_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("deletion_requests_team_status_idx").on(t.teamId, t.status)],
);

export const deletionVotes = sqliteTable(
  "deletion_votes",
  {
    requestId: text("request_id").notNull().references(() => deletionRequests.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    vote: text("vote", { enum: ["pending", "approve", "reject"] }).notNull().default("pending"),
    /** Optional comment left with the vote. */
    note: text("note"),
    votedAt: integer("voted_at", { mode: "timestamp_ms" }),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.userId] })],
);
