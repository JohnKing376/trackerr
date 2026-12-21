import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookOpen, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Video, XCircle } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { daysLeftLabel, plural, shortDate, weekdayName } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, FormError, Input, PageHeader, Skeleton } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { ReportCard } from "@/components/ReportCard";

export default function Review() {
  const [week, setWeek] = useState<string | undefined>();
  const q = useTeamQuery(["review", week ?? "current"], (t) => fetchers.review(t, week));
  const [linkOpen, setLinkOpen] = useState(false);
  const d = q.data;

  return (
    <div>
      <PageHeader
        title="Weekly review"
        description="Weekends are for looking back together. Walk through each person's week on the call."
        actions={
          <div className="flex items-center gap-1">
            <Button variant="secondary" size="sm" className="size-8 px-0" aria-label="Previous week" disabled={!d} onClick={() => d && setWeek(d.previousWeek)}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-36 text-center font-mono text-[13px] tabular">{d ? `${shortDate(d.weekStart)} – ${shortDate(d.weekEnd)}` : "…"}</span>
            <Button variant="secondary" size="sm" className="size-8 px-0" aria-label="Next week" disabled={!d?.nextWeek} onClick={() => d?.nextWeek && setWeek(d.nextWeek)}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        }
      />

      {q.isLoading || !d ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <Card className="mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <Stat label="Reports this week" value={d.totals.reports} />
              <Stat label="Milestones completed" value={d.totals.completed} tone="success" />
              <Stat label="Missed reports" value={d.totals.missed} tone={d.totals.missed ? "danger" : undefined} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {d.meetingLink ? (
                <a href={d.meetingLink} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-md bg-brand px-3.5 text-sm font-medium text-white hover:bg-brand-hover">
                  <Video className="size-4" /> Join review call
                </a>
              ) : (
                <span className="text-sm text-muted">{d.isAdmin ? "No call link yet." : "Your admin hasn't added a call link yet."}</span>
              )}
              {d.isAdmin && (
                <Button variant="secondary" onClick={() => setLinkOpen(true)}>
                  {d.meetingLink ? "Change link" : "Add call link"}
                </Button>
              )}
            </div>
          </Card>

          {d.topic?.title && (
            <Card as="section" className="mb-6">
              <div className="flex flex-wrap items-start justify-between gap-3 p-5">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[13px] text-muted">
                    <BookOpen className="size-4 text-brand" /> This week's topic, hosted by {d.topic.hostName ?? "a former member"}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold break-words">{d.topic.title}</h2>
                  {d.topic.prompt && <p className="mt-1 text-sm break-words text-muted">{d.topic.prompt}</p>}
                </div>
                <Link to={`/app/topics/${d.topic.id}`} className="shrink-0 text-[13px] font-medium text-brand-ink hover:underline">
                  Open topic
                </Link>
              </div>
              {d.topic.notes.length ? (
                <div className="divide-y divide-line border-t border-line">
                  {d.topic.notes.map((n) => (
                    <ReportCard key={n.id} report={n} />
                  ))}
                </div>
              ) : (
                <p className="border-t border-line px-5 py-3 text-sm text-muted">No notes yet. There's still time before Monday 08:00.</p>
              )}
            </Card>
          )}

          {!d.people.length ? (
            <EmptyState title="No members yet" />
          ) : (
            <div className="space-y-4">
              {d.people
                .slice()
                .sort((a, b) => b.daysReported - a.daysReported)
                .map((p) => (
                  <PersonCard key={p.userId} p={p} />
                ))}
            </div>
          )}
          <MeetingLinkModal open={linkOpen} onClose={() => setLinkOpen(false)} current={d.meetingLink} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "success" | "danger" }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className={cn("font-mono text-2xl font-semibold tabular", tone === "success" && "text-success", tone === "danger" && "text-danger")}>{value}</p>
    </div>
  );
}

type Person = NonNullable<Awaited<ReturnType<typeof fetchers.review>>>["people"][number];

function PersonCard({ p }: { p: Person }) {
  const [open, setOpen] = useState(false);
  const reports = p.days.flatMap((d) => d.entries.map((e) => e.report).filter((r): r is NonNullable<typeof r> => !!r));
  const weekdays = p.days;
  return (
    <Card as="article">
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-start">
        <div className="flex min-w-0 items-center gap-3 md:w-56">
          <Avatar name={p.name} size={36} />
          <div className="min-w-0">
            <Link to={`/app/members/${p.userId}`} className="block truncate font-medium hover:underline">
              {p.name}
            </Link>
            <p className="text-xs text-muted">
              <span className="font-mono tabular">{p.daysReported}</span> of {weekdays.length || 5} days reported
            </p>
          </div>
        </div>

        <div className="flex gap-1.5" aria-label="Days this week">
          {weekdays.map((d) => {
            const state = d.entries.some((e) => e.state === "upcoming") ? "upcoming" : d.submitted > 0 ? (d.skipped ? "partial" : "full") : d.skipped ? "missed" : d.entries.length ? "open" : "none";
            return (
              <div key={d.date} className="flex flex-col items-center gap-1">
                <span
                  title={`${weekdayName(d.date)}: ${d.submitted} reported, ${d.skipped} skipped`}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-md border font-mono text-xs font-semibold tabular",
                    state === "full" && "border-success/30 bg-success-soft text-success",
                    state === "partial" && "border-warning/40 bg-warning-soft text-amber-700 dark:text-warning",
                    state === "missed" && "border-danger/30 bg-danger-soft text-danger",
                    (state === "upcoming" || state === "open" || state === "none") && "border-line bg-surface-2 text-faint",
                  )}
                >
                  {state === "missed" ? "×" : state === "none" || state === "upcoming" ? "–" : d.submitted}
                </span>
                <span className="text-[10.5px] text-muted">{weekdayName(d.date)}</span>
              </div>
            );
          })}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
          {p.completed.map((m) => (
            <p key={m.id} className="flex items-start gap-1.5">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> <span className="min-w-0 break-words">Completed <span className="font-medium">{m.name}</span></span>
            </p>
          ))}
          {p.failed.map((m) => (
            <p key={m.id} className="flex items-start gap-1.5">
              <XCircle className="mt-0.5 size-4 shrink-0 text-danger" /> <span className="min-w-0 break-words">Missed deadline on <span className="font-medium">{m.name}</span></span>
            </p>
          ))}
          {p.approaching.map((m) => (
            <p key={m.id} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" /> <span className="min-w-0 flex-1 break-words font-medium">{m.name}</span>
              <Badge tone="warning" className="shrink-0 whitespace-nowrap">{daysLeftLabel(m.daysLeft)}</Badge>
            </p>
          ))}
          {p.missedReports > 0 && <p className="text-danger">{p.missedReports} milestone reports skipped this week</p>}
          {!p.completed.length && !p.failed.length && !p.approaching.length && !p.missedReports && <p className="text-muted">{plural(p.active.length, "active milestone")}, nothing flagged.</p>}
        </div>
      </div>
      {reports.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="flex w-full items-center justify-between border-t border-line px-5 py-2.5 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-ink"
          >
            {open ? "Hide" : "Read"} {reports.length} reports
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <div className="divide-y divide-line border-t border-line">
              {reports.map((r) => (
                <ReportCard key={r.id} report={r} />
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function MeetingLinkModal({ open, onClose, current }: { open: boolean; onClose: () => void; current: string | null }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const [link, setLink] = useState(current ?? "");
  const m = useMutation({
    mutationFn: () => call(client.teams[":teamId"].$patch(rpc({ param: { teamId }, json: { meetingLink: link.trim() || null } }))),
    onSuccess: () => {
      toast("Call link saved.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      onClose();
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Weekly review call"
      description="Paste a Google Meet or Zoom link. Everyone in the team sees a Join button."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending}>
            Save link
          </Button>
        </>
      }
    >
      <FormError message={m.error ? errorMessage(m.error) : null} />
      <Field label="Meeting link" hint="Leave empty to remove it.">
        {(p) => <Input {...p} type="url" placeholder="https://meet.google.com/abc-defg-hij" value={link} onChange={(e) => setLink(e.target.value)} />}
      </Field>
    </Modal>
  );
}