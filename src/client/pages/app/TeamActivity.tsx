import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, XCircle, Activity } from "lucide-react";
import { useTeam } from "@/lib/session";
import { fetchers, useTeamQuery, type FeedResponse } from "@/lib/queries";
import { relativeTime, shortDate } from "@/lib/format";
import { Avatar, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui";
import { ReportCard } from "@/components/ReportCard";
import { DeletionRequests } from "@/components/DeletionRequests";

type Item = FeedResponse["items"][number];

export default function TeamActivity() {
  const { teamId } = useTeam();
  const [member, setMember] = useState("");
  const [milestone, setMilestone] = useState("");
  const [date, setDate] = useState("");
  const team = useTeamQuery(["team"], fetchers.team);
  const milestones = useTeamQuery(["milestones", member || "all"], (t) => fetchers.milestones(t, member), !!member);

  const feed = useInfiniteQuery({
    queryKey: ["team", teamId, "feed", member, milestone, date],
    queryFn: ({ pageParam }) =>
      fetchers.feed(teamId, {
        ...(member ? { member } : {}),
        ...(milestone ? { milestone } : {}),
        ...(date ? { date } : {}),
        ...(pageParam ? { before: pageParam } : {}),
      }),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!teamId,
  });
  const items = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  const filtered = member || milestone || date;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Team activity" description="What everyone's been working on. React, ask questions, keep each other honest." />
      <DeletionRequests />
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <label className="sr-only" htmlFor="f-member">
          Member
        </label>
        <Select
          id="f-member"
          value={member}
          onChange={(e) => {
            setMember(e.target.value);
            setMilestone("");
          }}
        >
          <option value="">Everyone</option>
          {team.data?.members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="f-ms">
          Milestone
        </label>
        <Select id="f-ms" value={milestone} onChange={(e) => setMilestone(e.target.value)} disabled={!member}>
          <option value="">{member ? "All milestones" : "Pick a member first"}</option>
          {milestones.data?.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="f-date">
          Date
        </label>
        <Input id="f-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Report date" />
      </div>
      {filtered && (
        <button
          type="button"
          className="mb-3 text-[13px] font-medium text-brand-ink hover:underline"
          onClick={() => {
            setMember("");
            setMilestone("");
            setDate("");
          }}
        >
          Clear filters
        </button>
      )}
      <Card>
        {feed.isLoading ? (
          <div className="space-y-4 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : !items.length ? (
          <EmptyState
            icon={<Activity className="size-6" />}
            title={filtered ? "Nothing matches these filters" : "Your team hasn't submitted any updates yet"}
            body={filtered ? "Try another member, milestone or date." : "Be the first to share your progress."}
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((it) => (
              <li key={it.type === "report" ? it.report.id : it.event.id}>
                <FeedItem item={it} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {feed.hasNextPage && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => feed.fetchNextPage()} loading={feed.isFetchingNextPage}>
            Load older updates
          </Button>
        </div>
      )}
    </div>
  );
}

function FeedItem({ item }: { item: Item }) {
  if (item.type === "report") return <ReportCard report={item.report} />;
  const e = item.event;
  const d = (e.data ?? {}) as Record<string, string>;
  const meta = {
    extended: { Icon: CalendarPlus, cls: "text-brand", text: <>extended the deadline from <span className="font-mono">{shortDate(d.from)}</span> to <span className="font-mono">{shortDate(d.to)}</span></> },
    completed: { Icon: CheckCircle2, cls: "text-success", text: <>completed</> },
    failed: { Icon: XCircle, cls: "text-danger", text: <>missed the <span className="font-mono">{shortDate(d.deadline)}</span> deadline on</> },
  }[e.kind as "extended" | "completed" | "failed"];
  if (!meta) return null;
  return (
    <div className={`flex items-center gap-3 px-4 py-3 sm:px-5 ${e.kind === "failed" ? "bg-danger-soft/40" : e.kind === "completed" ? "bg-success-soft/40" : ""}`}>
      <span className="relative shrink-0">
        <Avatar name={e.authorName} size={32} />
        <meta.Icon className={`absolute -right-1 -bottom-1 size-4 rounded-full bg-surface ${meta.cls}`} />
      </span>
      <p className="min-w-0 flex-1 break-words text-sm">
        <span className="font-medium">{e.authorName}</span> {meta.text}{" "}
        <Link to={`/app/milestones/${e.milestoneId}`} className="font-medium text-brand-ink hover:underline">
          {e.milestoneName}
        </Link>
        {e.kind === "failed" && <span className="text-muted"> and it was marked Failed</span>}
      </p>
      <span className="shrink-0 text-xs text-faint">{relativeTime(e.createdAt)}</span>
    </div>
  );
}