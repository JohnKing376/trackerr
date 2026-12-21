import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ShieldAlert, X } from "lucide-react";
import { call, client, errorMessage, rpc } from "@/lib/api";
import { useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import { Avatar, Badge, Button, Card } from "./ui";
import { useToast } from "./ui/Toast";

function lockedHistory(s: { lockedReports: number; skippedDays?: number }) {
  const parts = [];
  if (s.lockedReports) parts.push(`${s.lockedReports} locked ${s.lockedReports === 1 ? "report" : "reports"}`);
  if (s.skippedDays) parts.push(`${s.skippedDays} skipped ${s.skippedDays === 1 ? "day" : "days"}`);
  return parts.join(" and ");
}

const kindLabel = { report: "an entry", milestone: "a milestone", reset: "all of their data" } as const;

/**
 * Requests to delete locked history. Every other member must approve;
 * one rejection stops it. Shown on Team activity, and on the dashboard
 * when the viewer still has to vote.
 */
export function DeletionRequests({ onlyNeedingMyVote }: { onlyNeedingMyVote?: boolean }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useTeamQuery(["deletion-requests"], fetchers.deletionRequests);

  const refresh = () => qc.invalidateQueries({ queryKey: ["team", teamId] });
  const vote = useMutation({
    mutationFn: (v: { id: string; vote: "approve" | "reject" }) =>
      call(client.teams[":teamId"]["deletion-requests"][":id"].vote.$post(rpc({ param: { teamId, id: v.id }, json: { vote: v.vote } }))),
    onSuccess: (r) => {
      toast(r.status === "approved" ? "Approved. Everyone agreed, so it's been deleted." : r.status === "rejected" ? "Rejected. Nothing was deleted." : "Approved. Waiting for the rest of the team.");
      refresh();
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => call(client.teams[":teamId"]["deletion-requests"][":id"].cancel.$post({ param: { teamId, id } })),
    onSuccess: () => {
      toast("Request cancelled. Nothing was deleted.");
      refresh();
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  const list = (q.data ?? []).filter((r) => (onlyNeedingMyVote ? r.status === "pending" && r.myVote === "pending" : true));
  if (!list.length) return null;

  return (
    <Card as="section" className="mb-6 border-warning/40">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
        <ShieldAlert className="size-4 text-warning" />
        <h2 className="text-[15px] font-semibold">{onlyNeedingMyVote ? "Your team needs your vote" : "Deletion requests"}</h2>
      </div>
      <p className="border-b border-line px-5 py-2.5 text-[13px] text-muted">
        Once a day has locked, deleting its reports, or a milestone that was skipped that day, needs every other member's approval. One rejection stops it.
      </p>
      <ul className="divide-y divide-line">
        {list.map((r) => (
          <li key={r.id} className="px-5 py-4">
            <div className="flex items-start gap-3">
              <Avatar name={r.requesterName} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium">{r.isMine ? "You" : r.requesterName}</span>{" "}
                  <span className="text-muted">{r.isMine ? "asked to delete" : "wants to delete"} {kindLabel[r.kind]}:</span>{" "}
                  <span className="font-medium break-words">{r.summary.title}</span>
                </p>
                {r.summary.detail && <p className="mt-0.5 text-[13px] break-words text-muted">{r.summary.detail}</p>}
                <p className="mt-0.5 text-xs text-faint">
                  Includes {lockedHistory(r.summary)} / {relativeTime(r.createdAt)}
                </p>
                {r.reason && <p className="mt-1.5 border-l-2 border-line pl-2.5 text-sm">{r.reason}</p>}

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {r.votes.map((v) => (
                    <span
                      key={v.userId}
                      title={`${v.name}: ${v.vote === "pending" ? "hasn't voted" : v.vote === "approve" ? "approved" : "rejected"}`}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                        v.vote === "approve" && "border-success/30 bg-success-soft text-success",
                        v.vote === "reject" && "border-danger/30 bg-danger-soft text-danger",
                        v.vote === "pending" && "border-line text-muted",
                      )}
                    >
                      {v.vote === "approve" ? <Check className="size-3" /> : v.vote === "reject" ? <X className="size-3" /> : null}
                      {v.name.split(" ")[0]}
                    </span>
                  ))}
                  <span className="ml-1 font-mono text-xs text-muted tabular">
                    {r.approved}/{r.total} approved
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                {r.status !== "pending" ? (
                  <Badge tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "neutral"}>
                    {r.status === "approved" ? "Deleted" : r.status === "rejected" ? "Rejected" : "Cancelled"}
                  </Badge>
                ) : r.isMine ? (
                  <Button size="sm" variant="ghost" loading={cancel.isPending && cancel.variables === r.id} onClick={() => cancel.mutate(r.id)}>
                    Cancel request
                  </Button>
                ) : r.myVote === "pending" ? (
                  <>
                    <Button size="sm" variant="secondary" loading={vote.isPending && vote.variables?.id === r.id && vote.variables.vote === "reject"} onClick={() => vote.mutate({ id: r.id, vote: "reject" })}>
                      Reject
                    </Button>
                    <Button size="sm" loading={vote.isPending && vote.variables?.id === r.id && vote.variables.vote === "approve"} onClick={() => vote.mutate({ id: r.id, vote: "approve" })}>
                      Approve
                    </Button>
                  </>
                ) : (
                  <Badge tone="success">You approved</Badge>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
