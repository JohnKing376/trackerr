import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarCheck, CheckCircle2, Flame, Lock, NotebookPen, Plus, Target, Trophy } from "lucide-react";
import { useMe, useTeam } from "@/lib/session";
import { draftKeys, hasDraft } from "@/lib/drafts";
import { useOfflineQueue, useOnline } from "@/lib/offline";
import { buildToday, type TodayRow } from "@/lib/offlineEntries";
import { isWeekday, localNow } from "@shared/dates";
import { fetchers, useTeamQuery, type Today } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { daysLeftLabel, firstName, greeting, longDate, plural, shortDate } from "@/lib/format";
import { Badge, Button, ButtonLink, Card, EmptyState, Skeleton } from "@/components/ui";
import { StatCard } from "@/components/StatCard";
import { ContributionGraph } from "@/components/ContributionGraph";
import { ReportCard } from "@/components/ReportCard";
import { ReportModal, type ReportTarget } from "@/components/ReportModal";
import { MilestoneModal } from "@/components/MilestoneModal";
import { DeletionRequests } from "@/components/DeletionRequests";
import { TopicCard } from "@/components/Topic";

function useStreakBump(value: number | undefined, teamId: string) {
  const [bump, setBump] = useState(false);
  useEffect(() => {
    if (value === undefined) return;
    const key = `trackerr-streak-${teamId}`;
    try {
      const prev = Number(localStorage.getItem(key) ?? value);
      if (value > prev) setBump(true);
      localStorage.setItem(key, String(value));
    } catch {}
  }, [value, teamId]);
  return bump;
}

export default function Dashboard() {
  const me = useMe().data!;
  const { team, teamId } = useTeam();
  const dash = useTeamQuery(["dashboard"], fetchers.dashboard);
  const today = useTeamQuery(["today"], fetchers.today);
  const topics = useTeamQuery(["topics", "current"], fetchers.topicsCurrent);
  const [target, setTarget] = useState<ReportTarget | null>(null);
  const [newMilestone, setNewMilestone] = useState(false);
  const bump = useStreakBump(dash.data?.stats.currentStreak, teamId);
  const hour = today.data?.now.hour ?? new Date().getHours();

  return (
    <div>
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">
            {greeting(hour)}, {firstName(me.user!.name)}.
          </h1>
          <p className="mt-1 text-sm text-muted">
            Here's where you stand today{team && me.teams.length > 1 ? <> in <span className="font-medium text-ink">{team.name}</span></> : ""}.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setNewMilestone(true)}>
          <Plus className="size-4" /> New milestone
        </Button>
      </header>

      {today.data?.lockout && (
        <div role="alert" className="mb-5 flex gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0 text-danger" />
          <p>
            <strong className="text-danger">You're locked out of reporting this week.</strong> An admin confirmed a report was marked on someone else's behalf. You can report again from Monday.
          </p>
        </div>
      )}

      <DeletionRequests dashboard />

      <section aria-label="Your stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dash.isLoading || !dash.data ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[104px]" />)
        ) : (
          <>
            <StatCard label="Current streak" value={dash.data.stats.currentStreak} unit={dash.data.stats.currentStreak === 1 ? "day" : "days"} icon={<Flame className="size-4" />} accent animate={bump} hint={`Best: ${plural(dash.data.stats.longestStreak, "day")}`} />
            <StatCard label="Reported this week" value={dash.data.stats.reportsThisWeek} unit="/ 5 days" icon={<CalendarCheck className="size-4" />} />
            <StatCard label="Active milestones" value={dash.data.stats.activeMilestones} icon={<Target className="size-4" />} />
            <StatCard label="Completed" value={dash.data.stats.completedMilestones} icon={<CheckCircle2 className="size-4" />} hint={dash.data.stats.failedMilestones ? `${dash.data.stats.failedMilestones} failed` : undefined} />
          </>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <TodayPanel data={today.data} loading={today.isLoading} onReport={setTarget} onNew={() => setNewMilestone(true)} />

          {topics.data?.topics.slice(0, 1).map((t) => (
            <TopicCard key={t.id} topic={t} compact />
          ))}

          <Card as="section">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="text-[15px] font-semibold">Recent team activity</h2>
              <Link to="/app/team/activity" className="text-[13px] font-medium text-brand-ink hover:underline">
                View all
              </Link>
            </div>
            {dash.isLoading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
              </div>
            ) : !dash.data?.recent.length ? (
              <EmptyState title="No updates yet" body="Your team hasn't submitted any updates yet. Be the first to share your progress." />
            ) : (
              <div className="divide-y divide-line">
                {dash.data.recent.slice(0, 4).map((r) => (
                  <ReportCard key={r.id} report={r} compact />
                ))}
              </div>
            )}
          </Card>
        </div>

        <aside className="min-w-0 space-y-6">
          <Card as="section" className="p-5">
            <h2 className="text-[15px] font-semibold">Upcoming deadlines</h2>
            {dash.isLoading ? (
              <Skeleton className="mt-4 h-20" />
            ) : !dash.data?.upcoming.length ? (
              <p className="mt-2 text-sm text-muted">No duration milestones with deadlines.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {dash.data.upcoming.map((u) => {
                  const warn = u.daysLeft <= dash.data!.deadlineWarningDays;
                  return (
                    <li key={u.id}>
                      <Link to={`/app/milestones/${u.id}`} className="group flex items-start justify-between gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-medium group-hover:text-brand-ink">{u.name}</span>
                          <span className="font-mono text-xs text-muted tabular">
                            {shortDate(u.endDate)}
                            {u.extended && " (extended)"}
                          </span>
                        </span>
                        <Badge tone={u.daysLeft < 0 ? "danger" : warn ? "warning" : "neutral"} className="shrink-0 whitespace-nowrap">
                          {warn && <AlertTriangle className="size-3" />}
                          {daysLeftLabel(u.daysLeft)}
                        </Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card as="section" className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Your activity</h2>
              <Link to="/app/profile" className="text-[13px] font-medium text-brand-ink hover:underline">
                Full year
              </Link>
            </div>
            {dash.data ? <ContributionGraph days={dash.data.graph.days} to={dash.data.graph.to} weeks={18} cell={10} gap={3} /> : <Skeleton className="h-28" />}
          </Card>

          <ButtonLink to="/app/team/leaderboard" variant="secondary" className="w-full">
            <Trophy className="size-4" /> See the leaderboard
          </ButtonLink>
        </aside>
      </div>

      <ReportModal target={target} onClose={() => setTarget(null)} />
      <MilestoneModal open={newMilestone} onClose={() => setNewMilestone(false)} />
    </div>
  );
}

function TodayPanel({ data: server, loading, onReport, onNew }: { data?: Today; loading: boolean; onReport: (t: ReportTarget) => void; onNew: () => void }) {
  const uid = useMe().data?.user?.id ?? "anon";
  const { teamId, team } = useTeam();
  const online = useOnline();
  const queue = useOfflineQueue(uid, teamId).items;
  const ms = useTeamQuery(["milestones", "me"], (t) => fetchers.milestones(t));
  const tz = team?.timezone ?? "Africa/Lagos";
  const days = buildToday({ online, serverDays: server?.days, milestones: ms.data, queue, timeZone: tz });
  const data = server ? { ...server, days, isWeekend: !isWeekday(localNow(new Date(), tz).date) } : undefined;
  if (loading || !data)
    return (
      <Card className="p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-4 h-16" />
        <Skeleton className="mt-2 h-16" />
      </Card>
    );

  if (!data.days.length) {
    return (
      <Card as="section" className="p-5">
        <h2 className="text-[15px] font-semibold">Today's reports</h2>
        <div className="mt-3 flex flex-col gap-3 rounded-md bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            {data.isWeekend
              ? "It's the weekend, so there are no daily reports. Look back at the week with your team instead."
              : `Reporting has closed for now. It reopens at midnight.`}
          </p>
          {data.isWeekend && (
            <ButtonLink to="/app/team/review" size="sm">
              Open weekly review
            </ButtonLink>
          )}
        </div>
      </Card>
    );
  }

  const locked = !!data.lockout;
  return (
    <>
      {data.days
        .slice()
        .reverse()
        .map((day) => {
          const done = day.milestones.filter((m) => m.report).length;
          return (
            <Card as="section" key={day.date}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="text-[15px] font-semibold">{day.isGrace ? `Yesterday, ${longDate(day.date)}` : "Today's reports"}</h2>
                  <p className="font-mono text-xs text-muted tabular">
                    {day.isGrace ? "Still open" : longDate(day.date)} <span aria-hidden>/</span> locks {day.locksAt}
                  </p>
                </div>
                {day.milestones.length > 0 && (
                  <Badge tone={done === day.milestones.length ? "success" : done > 0 ? "brand" : "neutral"}>
                    {done}/{day.milestones.length} reported
                  </Badge>
                )}
              </div>
              {day.milestones.length === 0 ? (
                <EmptyState
                  icon={<Target className="size-6" />}
                  title="You haven't set any milestones yet"
                  body="Start by defining something you want to accomplish. You'll report on it every weekday."
                  action={
                    <Button onClick={onNew}>
                      <Plus className="size-4" /> New milestone
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-line">
                  {day.milestones.map((m: TodayRow) => (
                    <li key={m.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        {m.clientId ? (
                          <span className="block break-words text-sm font-medium">
                            {m.name} <span className="ml-1 text-xs font-normal text-muted">(not synced yet)</span>
                          </span>
                        ) : (
                          <Link to={`/app/milestones/${m.id}`} className="block break-words text-sm font-medium hover:text-brand-ink">
                            {m.name}
                          </Link>
                        )}
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                          <span>{m.type === "daily" ? "Daily" : "Duration"}</span>
                          {m.endDate && <span className="font-mono tabular">Due {shortDate(m.endDate)}</span>}
                        </p>
                        {(m.queued ?? m.report) && <p className="mt-1.5 line-clamp-1 text-[13px] text-muted">{(m.queued ?? m.report)!.body}</p>}
                        {m.queued?.status === "rejected" && <p className="mt-1 text-xs text-danger">{m.queued.reason}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {m.queued ? (
                          <>
                            <Badge tone={m.queued.status === "rejected" ? "danger" : "warning"} dot>
                              {m.queued.status === "rejected" ? "Couldn't sync" : "Waiting to sync"}
                            </Badge>
                            {m.queued.status === "pending" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  onReport({ date: day.date, milestoneId: m.clientId ? null : m.id, milestoneClientId: m.clientId ?? null, milestoneName: m.name, existing: m.queued!.body, queued: true, locksAt: day.locksAt })
                                }
                              >
                                Edit
                              </Button>
                            )}
                          </>
                        ) : m.report ? (
                          <>
                            <Badge tone="success" dot>
                              Submitted
                            </Badge>
                            <Button size="sm" variant="ghost" disabled={locked} onClick={() => onReport({ date: day.date, milestoneId: m.id, milestoneName: m.name, existing: m.report!.body, locksAt: day.locksAt })}>
                              Edit
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            disabled={locked}
                            onClick={() => onReport({ date: day.date, milestoneId: m.clientId ? null : m.id, milestoneClientId: m.clientId ?? null, milestoneName: m.name, locksAt: day.locksAt })}
                          >
                            <NotebookPen className="size-3.5" /> {hasDraft(draftKeys.report(uid, teamId, day.date, m.clientId ?? m.id)) ? "Continue draft" : "Submit report"}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className={cn("flex flex-col gap-2 border-t border-line bg-surface-2/50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between", "rounded-b-lg")}>
                <p className="text-[13px] text-muted">
                  {day.queuedFreeform ? (
                    <span className="line-clamp-1">Free-form (waiting to sync): {day.queuedFreeform.body}</span>
                  ) : day.freeform ? (
                    <span className="line-clamp-1">Free-form: {day.freeform.body}</span>
                  ) : (
                    "Worked on something outside your milestones?"
                  )}
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={locked}
                  onClick={() =>
                    onReport({
                      date: day.date,
                      milestoneId: null,
                      milestoneName: "Free-form update",
                      existing: day.queuedFreeform?.body ?? day.freeform?.body,
                      queued: !!day.queuedFreeform,
                      locksAt: day.locksAt,
                    })
                  }
                >
                  {day.freeform ? "Edit update" : "Add free-form update"}
                </Button>
              </div>
            </Card>
          );
        })}
    </>
  );
}