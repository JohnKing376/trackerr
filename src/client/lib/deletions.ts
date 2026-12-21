import { fetchers, useTeamQuery } from "./queries";

export type DeletionRequest = Awaited<ReturnType<typeof fetchers.deletionRequests>>[number];

/** Pending deletion requests in the current team, indexed by what they'd delete. */
export function usePendingDeletions() {
  const q = useTeamQuery(["deletion-requests"], fetchers.deletionRequests);
  const pending = (q.data ?? []).filter((r) => r.status === "pending");
  const byTarget = new Map(pending.filter((r) => r.targetId).map((r) => [r.targetId!, r]));
  const myReset = pending.find((r) => r.kind === "reset" && r.isMine);
  return { pending, byTarget, myReset, isLoading: q.isLoading };
}
