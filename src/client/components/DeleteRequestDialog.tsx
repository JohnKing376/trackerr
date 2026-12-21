import { useMutation, useQueryClient } from "@tanstack/react-query";
import { call, client, errorMessage, rpc } from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { useDraft } from "@/lib/drafts";
import { Button, Field, FormError, Textarea } from "./ui";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/Toast";

type Kind = "report" | "milestone" | "reset";

const copy: Record<Kind, { title: string; what: string; confirm: string }> = {
  report: { title: "Delete this entry?", what: "this entry, with its reactions and questions", confirm: "Ask to delete entry" },
  milestone: { title: "Delete this milestone?", what: "this milestone and all its reports, reactions and questions", confirm: "Ask to delete milestone" },
  reset: { title: "Delete all your milestones and entries?", what: "everything you've logged in this team", confirm: "Ask to reset my data" },
};

/**
 * Deleting is a request to the team: the requester explains why, every other
 * member approves, and the item stays until they do. A team of one deletes
 * straight away.
 */
export function DeleteRequestDialog({
  open,
  onClose,
  kind,
  targetId,
  name,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  kind: Kind;
  targetId?: string;
  name?: string;
  onDeleted?: () => void;
}) {
  const { teamId } = useTeam();
  const uid = useMe().data?.user?.id ?? "anon";
  const qc = useQueryClient();
  const toast = useToast();
  const team = useTeamQuery(["team"], fetchers.team, open);
  const others = Math.max(0, (team.data?.members.length ?? 2) - 1);
  const solo = team.data ? others === 0 : false;
  const draft = useDraft(open ? `${uid}:delete-reason:${kind}:${targetId ?? "all"}` : null, "");
  const reason = draft.value;
  const c = copy[kind];

  const m = useMutation({
    mutationFn: () => {
      const query = { reason: reason.trim() };
      if (kind === "report") return call(client.teams[":teamId"].reports[":reportId"].$delete(rpc({ param: { teamId, reportId: targetId! }, query })));
      if (kind === "milestone") return call(client.teams[":teamId"].milestones[":id"].$delete(rpc({ param: { teamId, id: targetId! }, query })));
      return call(client.teams[":teamId"]["my-data"].$delete(rpc({ param: { teamId }, query })));
    },
    onSuccess: (r) => {
      draft.clear();
      onClose();
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      if ("requested" in r) {
        toast(`Request sent to ${r.approvers === 1 ? "your teammate" : `all ${r.approvers} teammates`}. It stays until everyone approves.`);
      } else {
        toast("Deleted.");
        onDeleted?.();
      }
    },
  });

  const valid = solo || reason.trim().length >= 5;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={c.title}
      description={name}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={m.isPending} disabled={!valid} onClick={() => m.mutate()}>
            {solo ? "Delete" : c.confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <FormError message={m.error ? errorMessage(m.error) : null} />
        {solo ? (
          <p className="text-muted">You're the only person in this team, so {c.what} will be deleted straight away. This can't be undone.</p>
        ) : (
          <>
            <p className="text-muted">
              Your team keeps each other honest, so deleting {c.what} needs approval from{" "}
              <strong className="text-ink">{others === 1 ? "your teammate" : `all ${others} teammates`}</strong>. Until then it stays where it is. One rejection keeps it.
            </p>
            <Field label="Why do you want to delete it?" hint="Your teammates see this when they vote.">
              {(p) => (
                <Textarea
                  {...p}
                  autoFocus
                  value={reason}
                  onChange={(e) => draft.setValue(e.target.value)}
                  placeholder="e.g. I created this by mistake, it duplicates my other milestone."
                  className="min-h-24"
                  maxLength={500}
                />
              )}
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}
