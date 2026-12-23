import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { call, client, errorMessage, rpc } from "@/lib/api";
import { useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import type { DeletionRequest } from "@/lib/deletions";
import { relativeTime } from "@/lib/format";
import { Avatar, Badge, Button, Card, Field, FormError, Textarea } from "./ui";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/Toast";
import { VoteChips } from "./PendingDeletion";
import { Leaving } from "./Collapse";

const kindLabel = { report: "an entry", milestone: "a milestone", reset: "all of their data" } as const;

/**
 * Requests to delete something. Every other member must approve; one
 * rejection keeps it. `dashboard` shows only what involves you right now:
 * your own pending requests and ones waiting for your vote.
 */
export function DeletionRequests({ dashboard }: { dashboard?: boolean }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useTeamQuery(["deletion-requests"], fetchers.deletionRequests);
  const [voting, setVoting] = useState<{ r: DeletionRequest; vote: "approve" | "reject" } | null>(null);

  const cancel = useMutation({
    mutationFn: (id: string) => call(client.teams[":teamId"]["deletion-requests"][":id"].cancel.$post({ param: { teamId, id } })),
    onSuccess: () => {
      toast("Request cancelled. Nothing was deleted.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [gone, setGone] = useState<Set<string>>(new Set());
  const list = (q.data ?? []).filter((r) => !gone.has(r.id) && (dashboard ? r.status === "pending" && (r.isMine || r.myVote === "pending") : true));

  // A decided request is shown to its requester once, briefly, then slides out and is marked seen.
  const decidedIds = list.filter((r) => r.isMine && r.status !== "pending").map((r) => r.id).join(",");
  useEffect(() => {
    if (!decidedIds) return;
    const t = setTimeout(() => setLeaving((s) => new Set([...s, ...decidedIds.split(",")])), 3500);
    return () => clearTimeout(t);
  }, [decidedIds]);
  const finish = (id: string) => {
    setGone((s) => new Set([...s, id]));
    void call(client.teams[":teamId"]["deletion-requests"][":id"].seen.$post({ param: { teamId, id } })).catch(() => {});
  };

  if (!list.length) return null;
  const allLeaving = list.every((r) => leaving.has(r.id));
  const needsMe = list.some((r) => r.status === "pending" && r.myVote === "pending");

  return (
    <Leaving leaving={allLeaving} onDone={() => list.forEach((r) => finish(r.id))} className="mb-6">
    <Card as="section">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
        <ShieldAlert className="size-4 text-warning" />
        <h2 className="text-[15px] font-semibold">{dashboard && needsMe ? "Your team needs your vote" : "Deletion requests"}</h2>
      </div>
      <p className="border-b border-line px-5 py-2.5 text-[13px] text-muted">Nothing is deleted until every other member approves. One rejection keeps it.</p>
      <ul className="divide-y divide-line">
        {list.map((r) => (
          <Leaving as="li" key={r.id} leaving={leaving.has(r.id) && !allLeaving} onDone={() => finish(r.id)}>
          <div className="px-5 py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex min-w-0 flex-1 gap-3">
                <Avatar name={r.requesterName} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-medium">{r.isMine ? "You" : r.requesterName}</span>{" "}
                    <span className="text-muted">{r.isMine ? "asked to delete" : "wants to delete"} {kindLabel[r.kind]}:</span>{" "}
                    <span className="font-medium break-words">{r.summary.title}</span>
                  </p>
                  {r.summary.detail && <p className="mt-0.5 text-[13px] break-words text-muted">{r.summary.detail}</p>}
                  <p className="mt-0.5 text-xs text-faint">{relativeTime(r.createdAt)}</p>
                  {r.reason && (
                    <div className="mt-2.5 rounded-md bg-surface-2 px-3 py-2">
                      <p className="text-[11.5px] text-muted">Reason</p>
                      <p className="mt-0.5 text-sm break-words">{r.reason}</p>
                    </div>
                  )}
                  <div className="mt-3">
                    <VoteChips r={r} />
                  </div>
                  {r.votes.some((v) => v.note) && (
                    <ul className="mt-2 space-y-1">
                      {r.votes
                        .filter((v) => v.note)
                        .map((v) => (
                          <li key={v.userId} className="text-[13px] break-words">
                            <span className="font-medium">{v.name.split(" ")[0]}</span> <span className="text-muted">{v.vote === "reject" ? "rejected" : "approved"}:</span> {v.note}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 justify-end gap-2">
                {r.status !== "pending" ? (
                  <Badge tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "neutral"}>
                    {r.status === "approved" ? "Deleted" : r.status === "rejected" ? "Rejected" : "Cancelled"}
                  </Badge>
                ) : r.isMine ? (
                  <Button size="sm" variant="secondary" loading={cancel.isPending && cancel.variables === r.id} onClick={() => cancel.mutate(r.id)}>
                    Cancel request
                  </Button>
                ) : r.myVote === "pending" ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setVoting({ r, vote: "reject" })}>
                      Reject
                    </Button>
                    <Button size="sm" onClick={() => setVoting({ r, vote: "approve" })}>
                      Approve
                    </Button>
                  </>
                ) : (
                  <Badge tone="success">You approved</Badge>
                )}
              </div>
            </div>
          </div>
          </Leaving>
        ))}
      </ul>
      <VoteDialog voting={voting} onClose={() => setVoting(null)} />
    </Card>
    </Leaving>
  );
}

function VoteDialog({ voting, onClose }: { voting: { r: DeletionRequest; vote: "approve" | "reject" } | null; onClose: () => void }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");
  const m = useMutation({
    mutationFn: () =>
      call(
        client.teams[":teamId"]["deletion-requests"][":id"].vote.$post(
          rpc({ param: { teamId, id: voting!.r.id }, json: { vote: voting!.vote, note: note.trim() || undefined } }),
        ),
      ),
    onSuccess: (r) => {
      toast(r.status === "approved" ? "Everyone approved, so it's been deleted." : r.status === "rejected" ? "Rejected. Nothing was deleted." : "Approved. Waiting for the rest of the team.");
      setNote("");
      onClose();
      qc.invalidateQueries({ queryKey: ["team", teamId] });
    },
  });
  const approve = voting?.vote === "approve";
  return (
    <Modal
      open={!!voting}
      onClose={onClose}
      title={approve ? "Approve this deletion?" : "Reject this deletion?"}
      description={voting ? `${voting.r.requesterName}: ${voting.r.summary.title}` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={approve ? "primary" : "danger"} loading={m.isPending} onClick={() => m.mutate()}>
            {approve ? "Approve" : "Reject"}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <p className="text-muted">
          {approve
            ? "If everyone approves, it's deleted for good."
            : "Rejecting keeps it. It also closes this request; they'd have to ask again."}
        </p>
        <Field label="Comment" optional hint={`${voting?.r.requesterName.split(" ")[0] ?? "They"} and the team will see this.`}>
          {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" maxLength={500} placeholder={approve ? "Makes sense." : "Keep it — you did work that day."} />}
        </Field>
      </div>
    </Modal>
  );
}
