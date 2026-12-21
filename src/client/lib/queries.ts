import { useQuery } from "@tanstack/react-query";
import { call, client , rpc } from "./api";
import { useTeam } from "./session";

const t = (teamId: string) => ({ param: { teamId } });

export const fetchers = {
  team: (teamId: string) => call(client.teams[":teamId"].$get(rpc(t(teamId)))),
  today: (teamId: string) => call(client.teams[":teamId"].today.$get(rpc(t(teamId)))),
  dashboard: (teamId: string) => call(client.teams[":teamId"].dashboard.$get(rpc(t(teamId)))),
  milestones: (teamId: string, user = "me") => call(client.teams[":teamId"].milestones.$get(rpc({ ...t(teamId), query: { user } }))),
  milestone: (teamId: string, id: string) => call(client.teams[":teamId"].milestones[":id"].$get({ param: { teamId, id } })),
  feed: (teamId: string, q: { member?: string; milestone?: string; date?: string; before?: string }) =>
    call(client.teams[":teamId"].feed.$get(rpc({ ...t(teamId), query: q }))),
  leaderboard: (teamId: string) => call(client.teams[":teamId"].leaderboard.$get(rpc(t(teamId)))),
  member: (teamId: string, userId: string, scope?: string) =>
    call(client.teams[":teamId"].members[":userId"].$get(rpc({ param: { teamId, userId }, query: scope ? { scope } : {} }))),
  history: (teamId: string, user?: string, to?: string) =>
    call(client.teams[":teamId"].history.$get(rpc({ ...t(teamId), query: { ...(user ? { user } : {}), ...(to ? { to } : {}) } }))),
  review: (teamId: string, week?: string) => call(client.teams[":teamId"].review.$get(rpc({ ...t(teamId), query: week ? { week } : {} }))),
  flags: (teamId: string, status: "open" | "resolved") => call(client.teams[":teamId"].flags.$get(rpc({ ...t(teamId), query: { status } }))),
  invites: (teamId: string) => call(client.teams[":teamId"].invites.$get(rpc(t(teamId)))),
  deletionRequests: (teamId: string) => call(client.teams[":teamId"]["deletion-requests"].$get({ param: { teamId } })),
  topicsCurrent: (teamId: string) => call(client.teams[":teamId"].topics.current.$get({ param: { teamId } })),
  topics: (teamId: string) => call(client.teams[":teamId"].topics.$get({ param: { teamId } })),
  topic: (teamId: string, id: string) => call(client.teams[":teamId"].topics[":id"].$get({ param: { teamId, id } })),
  notifications: () => call(client.me.notifications.$get()),
  integrations: () => call(client.me.integrations.$get()),
};

export type Dashboard = Awaited<ReturnType<typeof fetchers.dashboard>>;
export type ReportThread = Dashboard["recent"][number];
export type Today = Awaited<ReturnType<typeof fetchers.today>>;
export type FeedResponse = Awaited<ReturnType<typeof fetchers.feed>>;
export type Graph = Dashboard["graph"];

/** Team-scoped query; key starts with "team" so switching teams refetches everything. */
export function useTeamQuery<T>(key: unknown[], fn: (teamId: string) => Promise<T>, enabled = true) {
  const { teamId } = useTeam();
  return useQuery({ queryKey: ["team", teamId, ...key], queryFn: () => fn(teamId), enabled: enabled && !!teamId });
}
export type TopicView = Awaited<ReturnType<typeof fetchers.topic>>;
