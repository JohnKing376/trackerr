/**
 * Product rules that are still undecided live here, so they can change
 * without touching the rest of the codebase. See docs/PRODUCT.md → "Open decisions".
 */
export const rules = {
  /** Hour (local, 24h) at which the previous weekday's reports lock. */
  graceHour: 8,

  /**
   * Whose clock decides "end of day":
   *  - "team":   the team's timezone (set by the admin)       ← default
   *  - "member": each member's own timezone
   */
  reportingTimezone: "team" as "team" | "member",

  /** Fallback timezone for new teams and members. */
  defaultTimezone: "Africa/Lagos",

  /** Activity graph default scope: one team, or all of a member's teams combined. */
  activityGraphScope: "team" as "team" | "all",

  /** Does a failed milestone reset the owner's streak? Undecided — off by default. */
  failureResetsStreak: false,

  /** Does a free-form entry count toward the streak? Spec says milestone reports only. */
  freeformCountsForStreak: false,

  /**
   * Who may sign up through /signup and create teams.
   *  - "open":       anyone who signs up can create teams       ← default
   *  - "first-user": only the very first account (single-org installs)
   */
  adminRegistration: "open" as "open" | "first-user",

  /** Local hour (24h) at which evening WhatsApp reminders go out. */
  reminderHour: 19,

  /** "Approaching deadline" window, in days. */
  deadlineWarningDays: 3,

  /** Longest an offline entry can wait before it syncs, in hours. */
  offlineMaxHours: 72,

  /** Maximum characters in a daily report. */
  reportMaxLength: 2000,
} as const;

export type Rules = typeof rules;
