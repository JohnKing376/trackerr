import { Link, useParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { plural, shortDate } from "@/lib/format";
import { Card, EmptyState, PageHeader, Skeleton } from "@/components/ui";
import { TopicCard } from "@/components/Topic";

export default function Topics() {
  const { id } = useParams();
  return id ? <TopicDetail id={id} /> : <TopicsHome />;
}

function TopicsHome() {
  const current = useTeamQuery(["topics", "current"], fetchers.topicsCurrent);
  const all = useTeamQuery(["topics", "all"], fetchers.topics);
  const currentIds = new Set(current.data?.topics.map((t) => t.id));
  const past = (all.data ?? []).filter((t) => !currentIds.has(t.id) && t.title);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Weekly topic" description="One shared topic a week, alongside your own milestones. Hosting rotates through the team. Notes are optional and count toward your streak." />
      <div className="space-y-6">
        {current.isLoading ? <Skeleton className="h-48" /> : current.data?.topics.map((t) => <TopicCard key={t.id} topic={t} showNotes />)}
      </div>
      <h2 className="mt-10 mb-3 text-[15px] font-semibold">Past topics</h2>
      <Card>
        {all.isLoading ? (
          <Skeleton className="m-5 h-20" />
        ) : !past.length ? (
          <EmptyState icon={<BookOpen className="size-6" />} title="No past topics yet" body="Every week's topic and everyone's notes collect here." />
        ) : (
          <ul className="divide-y divide-line">
            {past.map((t) => (
              <li key={t.id}>
                <Link to={`/app/topics/${t.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-surface-2/60">
                  <span className="min-w-0">
                    <span className="block font-medium break-words">{t.title}</span>
                    <span className="text-xs text-muted">
                      <span className="font-mono tabular">{shortDate(t.weekStart)}</span> / hosted by {t.hostName ?? "a former member"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{plural(t.notes, "note")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function TopicDetail({ id }: { id: string }) {
  const q = useTeamQuery(["topic", id], (t) => fetchers.topic(t, id));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={q.data?.title ?? "Weekly topic"} crumbs={[{ label: "Weekly topic", to: "/app/topics" }, { label: q.data ? shortDate(q.data.weekStart) : "…" }]} />
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : !q.data ? (
        <Card>
          <EmptyState title="Topic not found" />
        </Card>
      ) : (
        <>
          <TopicCard topic={q.data} showNotes />
          {!q.data.notes.length && <p className="mt-4 text-center text-sm text-muted">No notes on this topic yet.</p>}
        </>
      )}
    </div>
  );
}
