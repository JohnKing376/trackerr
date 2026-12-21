import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Flame, Lock } from "lucide-react";
import { useMe, useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { longDate, shortDate } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { StatCard } from "@/components/StatCard";
import { ContributionGraph } from "@/components/ContributionGraph";
import { MilestoneStatus } from "@/components/MilestoneStatus";

export default function Profile() {
  const params = useParams();
  const me = useMe().data!;
  const { team, teamId } = useTeam();
  const userId = params.userId && params.userId !== me.user!.id ? params.userId : "me";
  const isMe = userId === "me";
  const [scope, setScope] = useState<"team" | "all">("team");
  const q = useTeamQuery(["member", userId, scope], (t) => fetchers.member(t, userId, scope));
  const [to, setTo] = useState<string | undefined>();
  const history = useQuery({
    queryKey: ["team", teamId, "history", userId, to ?? "now"],
    queryFn: () => fetchers.history(teamId, isMe ? undefined : userId, to),
    enabled: !!teamId,
  });

  if (q.isLoading) return <Skeleton className="h-72" />;
  if (!q.data) return <EmptyState title="Member not found" />;
  const { member: m, weeklyConsistency, milestones, graph } = q.data;

  return (
    <div>
      <PageHeader title={isMe ? "My profile" : m.name} crumbs={isMe ? undefined : [{ label: "Leaderboard", to: "/app/team/leaderboard" }, { label: m.name }]} />
      <Card className="mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <Avatar name={m.name} size={56} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{m.name}</p>
          <p className="text-sm text-muted">{isMe ? me.user!.email : m.role === "admin" ? `Admin of ${team?.name}` : `Member of ${team?.name}`}</p>
          <p className="mt-1 text-xs text-muted">
            Joined <span className="font-mono tabular">{shortDate(m.joinedOn)}</span>
          </p>
        </div>
        {isMe && me.teams.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {me.teams.map((t) => (
              <Badge key={t.id} tone={t.id === teamId ? "brand" : "neutral"}>
                {t.name}
                {t.role === "admin" && " (admin)"}
              </Badge>
            ))}
          </div>
        )}
        {m.lockedWeek && (
          <Badge tone="danger">
            <Lock className="size-3" /> Locked this week
          </Badge>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={`Streak in ${team?.name ?? "team"}`} value={m.currentStreak} unit="days" icon={<Flame className="size-4" />} accent />
        <StatCard label="Longest streak" value={m.longestStreak} unit="days" />
        <StatCard label="Total days reported" value={m.allTimeDays} />
        <StatCard label="This week" value={`${weeklyConsistency.reported}/${weeklyConsistency.possible}`} hint="Weekdays reported so far" />
      </div>

      <Card as="section" className="mt-6 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Activity</h2>
          {isMe && me.teams.length > 1 && (
            <Tabs
              value={scope}
              onChange={setScope}
              items={[
                { value: "team", label: "This team" },
                { value: "all", label: "All teams" },
              ]}
            />
          )}
        </div>
        <ContributionGraph days={graph.days} to={graph.to} />
      </Card>

      {/* grid-cols-1 = minmax(0,1fr): without it the single column below lg grows to fit the longest unbroken title. */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card as="section" className="min-w-0">
          <h2 className="border-b border-line px-5 py-3.5 text-[15px] font-semibold">Milestones</h2>
          {!milestones.length ? (
            <EmptyState title={isMe ? "You haven't set any milestones yet" : "No milestones yet"} />
          ) : (
            <ul className="divide-y divide-line">
              {milestones.map((ms) => (
                <li key={ms.id}>
                  <Link to={`/app/milestones/${ms.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2/60">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium">{ms.name}</span>
                      <span className="font-mono text-xs text-muted tabular">{ms.type === "daily" ? `Daily since ${shortDate(ms.startDate)}` : `${shortDate(ms.startDate)} – ${shortDate(ms.endDate)}`}</span>
                    </span>
                    <MilestoneStatus status={ms.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card as="section" className="min-w-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">Reporting history</h2>
            <span className="font-mono text-xs text-muted tabular">{history.data ? `${shortDate(history.data.from)} – ${shortDate(history.data.to)}` : ""}</span>
          </div>
          {history.isLoading ? (
            <Skeleton className="m-5 h-40" />
          ) : !history.data?.days.length ? (
            <EmptyState title="No reporting days yet" body="Your reporting history will appear here once you start checking in." />
          ) : (
            <ol className="divide-y divide-line">
              {history.data.days.map((d) => (
                <li key={d.date} className="px-5 py-3">
                  <p className="mb-1.5 text-xs font-medium text-muted">{longDate(d.date)}</p>
                  {!d.entries.length ? (
                    <p className="text-sm text-faint">No active milestones</p>
                  ) : (
                    <ul className="space-y-1">
                      {d.entries.map((e, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <StateDot state={e.state} />
                          <span className="min-w-0 flex-1">
                            <span className="break-words font-medium">{e.milestoneName ?? "Free-form update"}</span>
                            {e.report ? <span className="block line-clamp-2 break-words text-muted">{e.report.body}</span> : <span className="ml-1.5 text-muted">{stateLabel[e.state]}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
          {history.data?.earlierAvailable && (
            <div className="border-t border-line p-3 text-center">
              <Button variant="ghost" size="sm" onClick={() => setTo(prevDay(history.data!.from))}>
                Show earlier days
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

const stateLabel: Record<string, string> = {
  missed: "Skipped",
  not_submitted: "Not submitted yet",
  upcoming: "Upcoming",
  submitted: "Submitted",
  locked: "Submitted",
  weekend: "Weekend review",
};
function StateDot({ state }: { state: string }) {
  return (
    <span
      title={stateLabel[state]}
      className={cn(
        "mt-1.5 size-2 shrink-0 rounded-full",
        state === "submitted" || state === "locked" ? "bg-success" : state === "missed" ? "bg-danger" : state === "not_submitted" ? "bg-warning" : "bg-line-strong",
      )}
    />
  );
}
function prevDay(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}