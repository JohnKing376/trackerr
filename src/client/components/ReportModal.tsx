import { useMutation, useQueryClient } from "@tanstack/react-query";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { isNetworkError, isOnline, useOfflineQueue } from "@/lib/offline";
import { checkOfflineReport, queueReport } from "@/lib/offlineEntries";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { weekStart } from "@shared/dates";
import { draftKeys, useDraft } from "@/lib/drafts";
import { DraftStatusText, RestoredDraft } from "./DraftNotice";
import { longDate } from "@/lib/format";
import { Button, FormError, Textarea } from "./ui";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/Toast";

const MAX = 2000;

export interface ReportTarget {
  date: string;
  milestoneId: string | null;
  /** Set when reporting on a milestone that was itself created offline and hasn't synced. */
  milestoneClientId?: string | null;
  /** Set when editing a report that's still waiting to sync. */
  queued?: boolean;
  milestoneName: string;
  existing?: string | null;
  locksAt: string;
}

export function ReportModal({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const userId = useMe().data?.user?.id ?? "anon";
  const draft = useDraft(target ? draftKeys.report(userId, teamId, target.date, target.milestoneId ?? target.milestoneClientId ?? null) : null, target?.existing ?? "");
  const { team } = useTeam();
  const queue = useOfflineQueue(userId, teamId).items;
  const today = useTeamQuery(["today"], fetchers.today);
  const body = draft.value;
  const setBody = draft.setValue;

  const saveOffline = async () => {
    const t = target!;
    if (t.existing && !t.queued) throw new Error("Editing a submitted report needs a connection. Try again when you're back online.");
    checkOfflineReport(t.date, team?.timezone ?? "Africa/Lagos", today.data?.lockout?.week, weekStart);
    await queueReport({ userId, teamId, date: t.date, milestoneId: t.milestoneId, milestoneClientId: t.milestoneClientId, body, queue });
    return { offline: true as const, created: !t.existing };
  };

  const m = useMutation({
    mutationFn: async () => {
      // Milestones made offline, queued edits and no connection all go through the offline queue.
      if (!isOnline() || target!.milestoneClientId || target!.queued) return saveOffline();
      try {
        return await call(client.teams[":teamId"].reports.$put(rpc({ param: { teamId }, json: { date: target!.date, milestoneId: target!.milestoneId, body } })));
      } catch (e) {
        if (isNetworkError(e)) return saveOffline();
        throw e;
      }
    },
    onSuccess: (r) => {
      draft.clear();
      toast("offline" in r ? "Saved offline. It'll sync when you're back online." : r.created ? "Report submitted." : "Report updated.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      onClose();
    },
  });

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      title={target?.milestoneName ?? ""}
      description={
        target && (
          <span className="font-mono text-xs tabular">
            {longDate(target.date)} <span aria-hidden>/</span> editable until {target.locksAt}
          </span>
        )
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} disabled={body.trim().length < 3}>
            {target?.existing ? "Update report" : "Submit report"}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          m.mutate();
        }}
        className="space-y-3"
      >
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <RestoredDraft show={draft.restored} onDiscard={draft.discard} label={target?.existing ? "You have unsaved changes to this report." : "We brought back your unsent report."} />
        <label htmlFor="report-body" className="sr-only">
          Report
        </label>
        <Textarea
          id="report-body"
          autoFocus
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, MAX))}
          placeholder={target?.milestoneId ? "What did you accomplish on this milestone today?" : "What else did you work on today?"}
          className="min-h-44 text-[15px]"
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && body.trim().length >= 3) m.mutate();
          }}
        />
        <div className="flex justify-between text-xs text-muted">
          <span className="flex items-center gap-3">
            {draft.status === "idle" ? "Be specific. Your team reads this." : <DraftStatusText status={draft.status} />}
          </span>
          <span className="font-mono tabular">
            {body.length}/{MAX}
          </span>
        </div>
      </form>
    </Modal>
  );
}
