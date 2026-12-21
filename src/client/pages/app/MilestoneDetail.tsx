import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, PartyPopper, Trash2 } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { daysLeftLabel, longDate, relativeTime, shortDate } from "@/lib/format";
import { addDays, daysBetween } from "@shared/dates";
import { Button, Card, EmptyState, Field, FormError, Input, PageHeader, Skeleton } from "@/components/ui";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { MilestoneStatus } from "@/components/MilestoneStatus";
import { ReportCard } from "@/components/ReportCard";

const eventText: Record<string, (d: any) => string> = {
  created: () => "Created",
  extended: (d) => `Deadline extended from ${shortDate(d.from)} to ${shortDate(d.to)}`,
  completed: () => "Marked as completed",
  failed: (d) => `Missed the ${shortDate(d.deadline)} deadline, marked Failed`,
};

export default function MilestoneDetail() {
  const { id = "" } = useParams();
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const nav = useNavigate();
  const toast = useToast();
  const q = useTeamQuery(["milestone", id], (t) => fetchers.milestone(t, id));
  const [extendOpen, setExtendOpen] = useState(false);
  const [newEnd, setNewEnd] = useState("");
  const [confirmExtend, setConfirmExtend] = useState(false);
  const [confirmDone, setConfirmDone] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ["team", teamId] });
  const extend = useMutation({
    mutationFn: () => call(client.teams[":teamId"].milestones[":id"].extend.$post(rpc({ param: { teamId, id }, json: { endDate: newEnd } }))),
    onSuccess: () => {
      toast("Deadline extended. Your team can see the new date.");
      setConfirmExtend(false);
      setExtendOpen(false);
      refresh();
    },
    onError: (e) => {
      setConfirmExtend(false);
      toast(errorMessage(e), "error");
    },
  });
  const complete = useMutation({
    mutationFn: () => call(client.teams[":teamId"].milestones[":id"].complete.$post({ param: { teamId, id } })),
    onSuccess: () => {
      setConfirmDone(false);
      setCelebrate(true);
      setTimeout(() => setCelebrate(false), 2600);
      refresh();
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const del = useMutation({
    mutationFn: () => call(client.teams[":teamId"].milestones[":id"].$delete({ param: { teamId, id } })),
    onSuccess: (r) => {
      setConfirmDelete(false);
      if ("requested" in r) {
        toast("Some of it covers days that have locked, so your teammates have to approve first. We've asked them. Track it in Team activity.");
        refresh();
        return;
      }
      toast("Milestone deleted.");
      // Leave first so this page's query isn't refetched into a 404.
      nav("/app/milestones", { replace: true });
      refresh();
    },
    onError: (e) => {
      setConfirmDelete(false);
      toast(errorMessage(e), "error");
    },
  });

  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.error || !q.data)
    return (
      <Card>
        <EmptyState title="Milestone not found" body={q.error ? errorMessage(q.error) : undefined} />
      </Card>
    );

  const { milestone: m, events, reports, now } = q.data;
  const left = m.endDate ? daysBetween(now.date, m.endDate) : null;
  const canExtend = m.isOwner && m.status === "active" && m.type === "duration" && !m.extendedAt && left !== null && left >= 0;

  return (
    <div>
      <PageHeader
        crumbs={[{ label: m.isOwner ? "My milestones" : "Milestones", to: m.isOwner ? "/app/milestones" : undefined }, { label: m.name }]}
        title={m.name}
        description={m.isOwner ? undefined : `${m.ownerName}'s milestone`}
        actions={
          m.isOwner && (
            <>
              {m.status === "active" && (
                <>
                  {m.type === "duration" && (
                    <Button variant="secondary" disabled={!canExtend} title={m.extendedAt ? "Already extended once" : undefined} onClick={() => setExtendOpen(true)}>
                      <CalendarPlus className="size-4" /> {m.extendedAt ? "Extension used" : "Extend deadline"}
                    </Button>
                  )}
                  <Button onClick={() => setConfirmDone(true)}>
                    <CheckCircle2 className="size-4" /> Mark completed
                  </Button>
                </>
              )}
              <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" /> Delete
              </Button>
            </>
          )
        }
      />

      {celebrate && (
        <div role="status" className="animate-rise mb-5 flex items-center gap-3 rounded-lg border border-success/30 bg-success-soft p-4">
          <PartyPopper className="animate-pop size-6 text-success" />
          <p className="text-sm font-medium">Milestone completed. Nice work. Your team has been told.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {m.description && (
            <Card className="p-5">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.description}</p>
            </Card>
          )}
          <Card as="section">
            <h2 className="border-b border-line px-5 py-3.5 text-[15px] font-semibold">Reporting history</h2>
            {!reports.length ? (
              <EmptyState title="No reports yet" body="Your reporting history will appear here once you start checking in." />
            ) : (
              <div className="divide-y divide-line">
                {reports.map((r) => (
                  <ReportCard key={r.id} report={r} />
                ))}
              </div>
            )}
          </Card>
        </div>
        <aside className="min-w-0 space-y-6">
          <Card className="p-5">
            <dl className="space-y-3 text-sm">
              <Row label="Status">
                <MilestoneStatus status={m.status} />
              </Row>
              <Row label="Owner">{m.ownerName}</Row>
              <Row label="Type">{m.type === "daily" ? "Daily" : "Duration"}</Row>
              <Row label="Started">
                <span className="font-mono tabular">{shortDate(m.startDate)}</span>
              </Row>
              {m.endDate && (
                <Row label="Deadline">
                  <span className="text-right">
                    <span className="font-mono tabular">{shortDate(m.endDate)}</span>
                    {m.status === "active" && left !== null && <span className="block text-xs text-muted">{daysLeftLabel(left)}</span>}
                  </span>
                </Row>
              )}
              {m.originalEndDate && m.originalEndDate !== m.endDate && (
                <Row label="Original deadline">
                  <span className="font-mono text-muted line-through tabular">{shortDate(m.originalEndDate)}</span>
                </Row>
              )}
              <Row label="Created">{relativeTime(m.createdAt)}</Row>
              <Row label="Reports">
                <span className="font-mono tabular">{reports.length}</span>
              </Row>
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">History</h2>
            <ol className="mt-3 space-y-3 border-l border-line pl-4">
              {events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[20.5px] size-2 rounded-full border-2 border-surface bg-line-strong" />
                  <p>{eventText[e.kind]?.(e.data ?? {}) ?? e.kind}</p>
                  <p className="text-xs text-muted">{relativeTime(e.createdAt)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>

      <Modal
        open={extendOpen}
        onClose={() => setExtendOpen(false)}
        title="Extend deadline"
        description="Each milestone can be extended once, before its deadline passes. Your team will see the change."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setExtendOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!newEnd || !m.endDate || newEnd <= m.endDate} onClick={() => setConfirmExtend(true)}>
              Continue
            </Button>
          </>
        }
      >
        <FormError message={extend.error ? errorMessage(extend.error) : null} />
        <Field label="New deadline" hint={m.endDate ? `Current deadline: ${longDate(m.endDate)}` : undefined}>
          {(p) => <Input {...p} type="date" min={m.endDate ? addDays(m.endDate, 1) : undefined} value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />}
        </Field>
      </Modal>
      <ConfirmDialog
        open={confirmExtend}
        onClose={() => setConfirmExtend(false)}
        onConfirm={() => extend.mutate()}
        loading={extend.isPending}
        title="Use your one extension?"
        body={
          <>
            The deadline moves from <strong className="text-ink">{shortDate(m.endDate)}</strong> to <strong className="text-ink">{shortDate(newEnd)}</strong>. You can't extend this milestone again.
          </>
        }
        confirmLabel="Extend deadline"
      />
      <ConfirmDialog
        open={confirmDone}
        onClose={() => setConfirmDone(false)}
        onConfirm={() => complete.mutate()}
        loading={complete.isPending}
        title="Mark as completed?"
        body="You'll stop reporting on this milestone, and your team will be told you finished it."
        confirmLabel="Mark completed"
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => del.mutate()}
        loading={del.isPending}
        tone="danger"
        title="Delete this milestone?"
        body="This permanently deletes the milestone and all its reports, reactions and questions. If it was active on a day that has already locked, reported or skipped, every other member of the team has to approve first."
        confirmLabel="Delete milestone"
      />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right">{children}</dd>
    </div>
  );
}