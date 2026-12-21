import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Hourglass, X } from "lucide-react";
import { call, client, errorMessage } from "@/lib/api";
import { useTeam } from "@/lib/session";
import type { DeletionRequest } from "@/lib/deletions";
import { cn } from "@/lib/cn";
import { Badge, Button } from "./ui";
import { useToast } from "./ui/Toast";

export function PendingBadge() {
  return (
    <Badge tone="warning">
      <Hourglass className="size-3" /> Deletion pending
    </Badge>
  );
}

export function VoteChips({ r }: { r: DeletionRequest }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {r.votes.map((v) => (
        <span
          key={v.userId}
          title={`${v.name}: ${v.vote === "pending" ? "hasn't voted yet" : v.vote === "approve" ? "approved" : "rejected"}`}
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
  );
}

/** Shown on the item itself while its deletion waits for the team. */
export function PendingDeletionBanner({ r, what = "this" }: { r: DeletionRequest; what?: string }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const cancel = useMutation({
    mutationFn: () => call(client.teams[":teamId"]["deletion-requests"][":id"].cancel.$post({ param: { teamId, id: r.id } })),
    onSuccess: () => {
      toast("Request cancelled. Nothing was deleted.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  return (
    <div role="status" className="rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-medium text-ink">
            <Hourglass className="size-4 text-warning" />
            {r.isMine ? `You asked to delete ${what}.` : `${r.requesterName} asked to delete ${what}.`} It stays until everyone approves.
          </p>
          {r.reason && <p className="mt-1.5 border-l-2 border-warning/50 pl-2.5 break-words text-ink">"{r.reason}"</p>}
        </div>
        {r.isMine && (
          <Button size="sm" variant="secondary" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel request
          </Button>
        )}
      </div>
      <div className="mt-3">
        <VoteChips r={r} />
      </div>
    </div>
  );
}
