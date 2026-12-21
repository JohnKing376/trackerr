import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarRange, Hourglass, Plus, Repeat, Target } from "lucide-react";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { daysLeftLabel, plural, shortDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, Skeleton, Tabs } from "@/components/ui";
import { MilestoneModal } from "@/components/MilestoneModal";
import { MilestoneStatus } from "@/components/MilestoneStatus";
import { usePendingDeletions } from "@/lib/deletions";
import { useOfflineQueue } from "@/lib/offline";
import { useMe, useTeam } from "@/lib/session";
import { daysBetween } from "@shared/dates";

type Filter = "active" | "completed" | "failed";

export default function Milestones() {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get("new") === "1");
  const [filter, setFilter] = useState<Filter>("active");
  const q = useTeamQuery(["milestones", "me"], (t) => fetchers.milestones(t));
  const pending = usePendingDeletions().byTarget;
  const uid = useMe().data?.user?.id;
  const { teamId } = useTeam();
  const queuedMilestones = useOfflineQueue(uid, teamId).items.filter((q) => q.kind === "milestone");
  const today = useTeamQuery(["today"], fetchers.today);
  useEffect(() => {
    if (params.get("new")) setParams({}, { replace: true });
  }, [params, setParams]);

  const list = (q.data ?? []).filter((m) => m.status === filter);
  const counts = { active: 0, completed: 0, failed: 0 };
  for (const m of q.data ?? []) counts[m.status]++;
  const todayDate = today.data?.now.date;

  return (
    <div>
      <PageHeader
        title="My milestones"
        description="Goals you've set for yourself in this team. Only you can report on them."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> New milestone
          </Button>
        }
      />
      {queuedMilestones.length > 0 && (
        <ul className="mb-5 space-y-2">
          {queuedMilestones.map((q) => (
            <li key={q.clientId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-line-strong bg-surface px-4 py-3">
              <span className="min-w-0">
                <span className="block font-medium break-words">{String(q.data.name)}</span>
                <span className="text-xs text-muted">{q.data.type === "daily" ? "Daily" : `Due ${String(q.data.endDate)}`} / made offline</span>
                {q.status === "rejected" && <span className="mt-0.5 block text-xs text-danger">{q.reason}</span>}
              </span>
              <Badge tone={q.status === "rejected" ? "danger" : "warning"} dot>
                {q.status === "rejected" ? "Couldn't sync" : "Waiting to sync"}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Tabs
        value={filter}
        onChange={setFilter}
        className="mb-4"
        items={[
          { value: "active", label: `Active ${counts.active || ""}` },
          { value: "completed", label: `Completed ${counts.completed || ""}` },
          { value: "failed", label: `Failed ${counts.failed || ""}` },
        ]}
      />
      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : !list.length ? (
        <Card>
          <EmptyState
            icon={<Target className="size-6" />}
            title={filter === "active" ? "You haven't set any milestones yet" : `No ${filter} milestones`}
            body={filter === "active" ? "Start by defining something you want to accomplish." : undefined}
            action={
              filter === "active" && (
                <Button onClick={() => setOpen(true)}>
                  <Plus className="size-4" /> New milestone
                </Button>
              )
            }
          />
        </Card>
      ) : (
        // grid-cols-1 = minmax(0,1fr): without it the implicit column grows to fit the longest unbroken string.
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((m) => {
            const pct = m.totalWeekdays ? (m.reportCount / m.totalWeekdays) * 100 : m.elapsedWeekdays ? (m.reportCount / m.elapsedWeekdays) * 100 : 0;
            const left = m.endDate && todayDate ? daysBetween(todayDate, m.endDate) : null;
            const del = pending.get(m.id);
            return (
              <li key={m.id} className="min-w-0">
                <Link
                  to={`/app/milestones/${m.id}`}
                  className="flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface transition-colors hover:border-line-strong"
                >
                  <div className="flex-1 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words font-medium">{m.name}</h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        {m.type === "daily" ? <Repeat className="size-3.5 shrink-0" /> : <CalendarRange className="size-3.5 shrink-0" />}
                        {m.type === "daily" ? (
                          <>Daily since <span className="font-mono tabular">{shortDate(m.startDate)}</span></>
                        ) : (
                          <span className="font-mono tabular">
                            {shortDate(m.startDate)} – {shortDate(m.endDate)}
                          </span>
                        )}
                        {m.extendedAt && <Badge className="ml-1">Extended</Badge>}
                      </p>
                    </div>
                    <MilestoneStatus status={m.status} />
                  </div>
                  {m.description && <p className="mt-2 line-clamp-2 break-words text-sm text-muted">{m.description}</p>}
                  <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-xs text-muted">
                      <span>
                        {m.totalWeekdays ? `Reported ${m.reportCount} of ${m.totalWeekdays} weekdays` : `${plural(m.reportCount, "report")} on ${plural(m.elapsedWeekdays, "weekday")}`}
                      </span>
                      {m.status === "active" && left !== null && <span className={left <= 3 ? "font-medium text-amber-600 dark:text-warning" : ""}>{daysLeftLabel(left)}</span>}
                    </div>
                    <ProgressBar value={pct} tone={m.status === "failed" ? "danger" : m.status === "completed" ? "success" : "brand"} label={`${m.name} progress`} />
                  </div>
                  </div>
                  {del && (
                    <div className="flex items-center gap-2 border-t border-line bg-surface-2/60 px-4 py-2.5 text-xs">
                      <Hourglass className="size-3.5 shrink-0 text-amber-600 dark:text-warning" />
                      <span className="text-ink">Deletion pending</span>
                      <span className="ml-auto font-mono text-muted tabular">
                        {del.approved} of {del.total} approved
                      </span>
                    </div>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <MilestoneModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}