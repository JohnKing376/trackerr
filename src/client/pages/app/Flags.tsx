import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Flag, ShieldCheck } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { longDate, relativeTime } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, FormError, PageHeader, Select, Skeleton, Tabs, Textarea } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

type Row = Awaited<ReturnType<typeof fetchers.flags>>[number];

export default function Flags() {
  const [status, setStatus] = useState<"open" | "resolved">("open");
  const q = useTeamQuery(["flags", status], (t) => fetchers.flags(t, status));
  const [acting, setActing] = useState<Row | null>(null);
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const dismiss = useMutation({
    mutationFn: (id: string) => call(client.teams[":teamId"].flags[":id"].dismiss.$post({ param: { teamId, id } })),
    onSuccess: () => {
      toast("Flag dismissed.");
      qc.invalidateQueries({ queryKey: ["team", teamId, "flags"] });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Flagged reports"
        description="Members flag reports they think were marked by someone else. Review each one, then dismiss it or lock the person out until Monday."
        actions={
          <Tabs
            value={status}
            onChange={setStatus}
            items={[
              { value: "open", label: "Needs review" },
              { value: "resolved", label: "Resolved" },
            ]}
          />
        }
      />
      {q.isLoading ? (
        <Skeleton className="h-40" />
      ) : !q.data?.length ? (
        <Card>
          <EmptyState icon={<ShieldCheck className="size-6" />} title={status === "open" ? "Nothing to review" : "No resolved flags yet"} body={status === "open" ? "When a member flags a report, it shows up here." : undefined} />
        </Card>
      ) : (
        <ul className="space-y-3">
          {q.data.map((r) => (
            <Card as="li" key={r.flag.id} className="p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Flag className="size-4 text-danger" />
                <span className="font-medium">{r.flaggedByName}</span>
                <span className="text-muted">flagged a report {relativeTime(r.flag.createdAt)}</span>
                {r.flag.status !== "open" && <Badge tone={r.flag.status === "actioned" ? "danger" : "neutral"}>{r.flag.status === "actioned" ? "Lockout applied" : "Dismissed"}</Badge>}
              </div>
              <blockquote className="mt-2 border-l-2 border-danger/40 pl-3 text-sm text-ink">{r.flag.reason}</blockquote>
              <div className="mt-4 rounded-md border border-line bg-surface-2/60 p-4">
                <div className="flex items-center gap-2 text-sm">
                  <Avatar name={r.authorName} size={24} className="shrink-0" />
                  <span className="shrink-0 font-medium">{r.authorName}</span>
                  <span className="min-w-0 break-words text-muted">on {r.milestoneName ?? "a free-form update"}</span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-faint">{longDate(r.report.reportDate)}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{r.report.body}</p>
              </div>
              {r.flag.status === "open" && (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" loading={dismiss.isPending && dismiss.variables === r.flag.id} onClick={() => dismiss.mutate(r.flag.id)}>
                    Dismiss flag
                  </Button>
                  <Button variant="danger" onClick={() => setActing(r)}>
                    Apply lockout
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </ul>
      )}
      <LockoutModal row={acting} onClose={() => setActing(null)} />
    </div>
  );
}

function LockoutModal({ row, onClose }: { row: Row | null; onClose: () => void }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const team = useTeamQuery(["team"], fetchers.team);
  const [userId, setUserId] = useState("");
  const [note, setNote] = useState("");
  const chosen = userId || row?.report.userId || "";
  const m = useMutation({
    mutationFn: () => call(client.teams[":teamId"].flags[":id"].lockout.$post(rpc({ param: { teamId, id: row!.flag.id }, json: { userId: chosen, note: note || undefined } }))),
    onSuccess: () => {
      toast("Lockout applied until Monday.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      setUserId("");
      setNote("");
      onClose();
    },
  });
  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title="Apply lockout"
      description="The person you choose can't submit or edit reports for the rest of this week. It resets on Monday, and they're notified."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={m.isPending} disabled={!chosen} onClick={() => m.mutate()}>
            Lock out until Monday
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <Field label="Who marked on someone else's behalf?" hint="Usually the person who logged into the account. Defaults to the report's owner.">
          {(p) => (
            <Select {...p} value={chosen} onChange={(e) => setUserId(e.target.value)}>
              {team.data?.members.map((mm) => (
                <option key={mm.userId} value={mm.userId}>
                  {mm.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note to the member" optional>
          {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" maxLength={300} />}
        </Field>
      </div>
    </Modal>
  );
}