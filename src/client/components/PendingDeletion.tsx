import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Hourglass, X } from "lucide-react";
import { call, client, errorMessage } from "@/lib/api";
import { useTeam } from "@/lib/session";
import type { DeletionRequest } from "@/lib/deletions";
import { cn } from "@/lib/cn";
import { Avatar, Badge, Button } from "./ui";
import { useToast } from "./ui/Toast";

export function PendingBadge() {
  return (
    <Badge tone="warning">
      <Hourglass className="size-3" /> Deletion pending
    </Badge>
  );
}

export function VoteChips({ r }: { r: DeletionRequest }) {
  const pct = r.total ? (r.approved / r.total) * 100 : 0;
  return (
    <div>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {r.votes.map((v) => (
          <li key={v.userId} className="flex items-center gap-2 text-[13px]">
            <span className="relative">
              <Avatar name={v.name} size={22} />
              {v.vote !== "pending" && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full ring-2 ring-surface",
                    v.vote === "approve" ? "bg-success" : "bg-danger",
                  )}
                >
                  {v.vote === "approve" ? <Check className="size-2.5 text-white" strokeWidth={3.5} /> : <X className="size-2.5 text-white" strokeWidth={3.5} />}
                </span>
              )}
            </span>
            <span className="text-ink">{v.name.split(" ")[0]}</span>
            <span className={cn("text-xs", v.vote === "approve" ? "text-success" : v.vote === "reject" ? "text-danger" : "text-faint")}>
              {v.vote === "approve" ? "Approved" : v.vote === "reject" ? "Rejected" : "Waiting"}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={r.approved} aria-valuemin={0} aria-valuemax={r.total} aria-label="Approvals">
          <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <span className="shrink-0 font-mono text-xs text-muted tabular">
          {r.approved} of {r.total} approved
        </span>
      </div>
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
  const waiting = r.total - r.approved;
  return (
    <section role="status" aria-label="Deletion pending" className="rounded-lg border border-line bg-surface">
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning-soft text-amber-600 dark:text-warning">
          <Hourglass className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Deletion pending</p>
              <p className="mt-0.5 text-[13px] text-muted">
                {r.isMine ? "You asked" : `${r.requesterName} asked`} to delete {what}. It stays until {waiting === 1 ? "1 more teammate approves" : `${waiting} more teammates approve`}.
              </p>
            </div>
            {r.isMine && (
              <Button size="sm" variant="ghost" className="-mr-2 -mt-1" loading={cancel.isPending} onClick={() => cancel.mutate()}>
                Cancel request
              </Button>
            )}
          </div>
          {r.reason && (
            <div className="mt-3 rounded-md bg-surface-2 px-3 py-2.5">
              <p className="text-[11.5px] text-muted">Reason</p>
              <p className="mt-0.5 text-sm break-words text-ink">{r.reason}</p>
            </div>
          )}
          <div className="mt-4">
            <VoteChips r={r} />
          </div>
        </div>
      </div>
    </section>
  );
}
