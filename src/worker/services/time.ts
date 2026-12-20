import { rules } from "@shared/config";
import { localNow, type LocalNow } from "@shared/dates";
import type { SessionUser, TeamContext } from "../env";

/** The timezone that decides "today" and report locking for this member in this team. */
export function reportingTimezone(team: { timezone: string }, user?: { timezone: string | null } | null): string {
  if (rules.reportingTimezone === "member" && user?.timezone) return user.timezone;
  return team.timezone || rules.defaultTimezone;
}

export function nowFor(team: Pick<TeamContext, "timezone">, user?: Pick<SessionUser, "timezone"> | null, at = new Date()): LocalNow {
  return localNow(at, reportingTimezone(team, user));
}
