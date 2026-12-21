import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Flag, HandHeart, MessageCircleQuestion, PartyPopper, ThumbsUp, CornerDownRight, Trash2 } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { draftKeys, hasDraft, useDraft } from "@/lib/drafts";
import { DraftStatusText } from "./DraftNotice";
import type { ReportThread } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { longDate, relativeTime } from "@/lib/format";
import { Avatar, Badge, Button, Field, Textarea, FormError } from "./ui";
import { Modal } from "./ui/Modal";
import { DeleteRequestDialog } from "./DeleteRequestDialog";
import { PendingBadge } from "./PendingDeletion";
import { usePendingDeletions } from "@/lib/deletions";
import { useToast } from "./ui/Toast";

const REACTIONS = [
  { kind: "celebrate", label: "Celebrate", Icon: PartyPopper },
  { kind: "support", label: "Support", Icon: HandHeart },
  { kind: "like", label: "Like", Icon: ThumbsUp },
] as const;

export function ReportCard({ report, compact }: { report: ReportThread; compact?: boolean }) {
  const { teamId } = useTeam();
  const me = useMe().data?.user;
  const qc = useQueryClient();
  const toast = useToast();
  const uid = me?.id ?? "anon";
  // Reopen a question or reply that was being typed before a reload.
  const [asking, setAsking] = useState(() => !compact && hasDraft(draftKeys.question(uid, report.id, null)));
  const [replyTo, setReplyTo] = useState<string | null>(() =>
    compact ? null : (report.questions.find((q) => hasDraft(draftKeys.question(uid, report.id, q.id)))?.id ?? null),
  );
  const textDraft = useDraft(asking || replyTo ? draftKeys.question(uid, report.id, replyTo) : null, "");
  const text = textDraft.value;
  const setText = textDraft.setValue;
  const [flagOpen, setFlagOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isMine = me?.id === report.userId;
  const pendingDeletion = usePendingDeletions().byTarget.get(report.id);

  const refresh = () => qc.invalidateQueries({ queryKey: ["team", teamId] });

  const react = useMutation({
    mutationFn: (kind: (typeof REACTIONS)[number]["kind"]) =>
      call(client.teams[":teamId"].reports[":reportId"].reactions.$post(rpc({ param: { teamId, reportId: report.id }, json: { kind } }))),
    onSuccess: refresh,
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const comment = useMutation({
    mutationFn: () =>
      call(
        client.teams[":teamId"].reports[":reportId"].comments.$post(rpc({
          param: { teamId, reportId: report.id },
          json: { body: text, parentId: replyTo },
        })),
      ),
    onSuccess: () => {
      textDraft.clear();
      setAsking(false);
      setReplyTo(null);
      refresh();
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const composer = (placeholder: string) => (
    <form
      className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) comment.mutate();
      }}
    >
      <div className="flex-1">
        <Textarea autoFocus={!textDraft.restored} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className="min-h-16 w-full" maxLength={1000} />
        <div className="mt-1 min-h-4">
          <DraftStatusText status={textDraft.status} />
          {textDraft.restored && textDraft.status === "idle" && <span className="text-xs text-muted">Unsent draft restored</span>}
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={comment.isPending} disabled={!text.trim()}>
          {replyTo ? "Reply" : "Ask"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            textDraft.discard();
            setAsking(false);
            setReplyTo(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );

  return (
    <article className="px-4 py-4 sm:px-5">
      <div className="flex gap-3">
        <Avatar name={report.authorName} size={32} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm">
            <span className="font-medium text-ink">{report.authorName}</span>
            <span className="text-muted">{report.topicId ? "wrote about" : "reported on"}</span>
            {report.topicId ? (
              <Link to={`/app/topics/${report.topicId}`} className="font-medium break-words text-brand-ink hover:underline">
                Weekly topic: {report.topicTitle}
              </Link>
            ) : report.milestoneId ? (
              <Link to={`/app/milestones/${report.milestoneId}`} className="min-w-0 break-words font-medium text-brand-ink hover:underline">
                {report.milestoneName}
              </Link>
            ) : (
              <Badge>Free-form update</Badge>
            )}
          </div>
          <p className="mt-0.5 font-mono text-[11.5px] text-faint tabular">
            {longDate(report.reportDate)} <span aria-hidden>/</span> {relativeTime(report.createdAt)}
            {report.updatedAt && <span> (edited)</span>}
            {report.offline && <span> / added offline</span>}
          </p>
          {pendingDeletion && (
            <div className="mt-1.5" title={pendingDeletion.reason ? `Reason: ${pendingDeletion.reason}` : undefined}>
              <PendingBadge />
            </div>
          )}
          <p className={cn("mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-relaxed text-ink", compact && "line-clamp-3")}>{report.body}</p>

          {!compact && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {REACTIONS.map(({ kind, label, Icon }) => {
                  const r = report.reactions[kind];
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={r.mine}
                      aria-label={`${label}${r.count ? ` (${r.count})` : ""}`}
                      title={label}
                      onClick={() => react.mutate(kind)}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
                        r.mine ? "border-brand/40 bg-brand-soft text-brand-ink" : "border-line text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      <Icon className={cn("size-3.5", r.mine && "animate-pop")} />
                      {r.count > 0 && <span className="tabular">{r.count}</span>}
                    </button>
                  );
                })}
                {!isMine && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(null);
                        setAsking(true);
                      }}
                      className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-ink"
                    >
                      <MessageCircleQuestion className="size-3.5" /> Ask a question
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlagOpen(true)}
                      className="ml-auto inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs text-faint hover:bg-surface-2 hover:text-danger"
                      title="Flag this report"
                    >
                      <Flag className="size-3.5" /> <span className="sr-only sm:not-sr-only">Flag</span>
                    </button>
                  </>
                )}
                {isMine && !pendingDeletion && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="ml-auto inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs text-faint hover:bg-surface-2 hover:text-danger"
                    title="Delete this entry"
                  >
                    <Trash2 className="size-3.5" /> <span className="sr-only sm:not-sr-only">Delete</span>
                  </button>
                )}
              </div>
              {asking && !replyTo && composer(`What would you like to ask ${report.authorName.split(" ")[0]}?`)}

              {report.questions.length > 0 && (
                <ul className="mt-3 space-y-3 border-l-2 border-line pl-3.5">
                  {report.questions.map((q) => (
                    <li key={q.id}>
                      <div className="flex items-start gap-2">
                        <Avatar name={q.authorName} size={22} />
                        <div className="min-w-0 text-sm">
                          <span className="font-medium">{q.authorName}</span> <span className="text-muted">asked</span>
                          <p className="break-words text-ink">{q.body}</p>
                        </div>
                      </div>
                      {q.replies.map((r) => (
                        <div key={r.id} className="mt-2 ml-7 flex items-start gap-2">
                          <CornerDownRight className="mt-1 size-3.5 shrink-0 text-faint" />
                          <div className="min-w-0 text-sm">
                            <span className="font-medium">{r.authorName}</span>
                            <p className="break-words text-ink">{r.body}</p>
                          </div>
                        </div>
                      ))}
                      {replyTo === q.id ? (
                        <div className="ml-7">{composer("Write a reply")}</div>
                      ) : (
                        <button
                          type="button"
                          className="mt-1 ml-7 text-xs font-medium text-muted hover:text-ink"
                          onClick={() => {
                            setAsking(false);
                            setReplyTo(q.id);
                          }}
                        >
                          Reply
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
      <FlagDialog open={flagOpen} onClose={() => setFlagOpen(false)} reportId={report.id} author={report.authorName} />
      <DeleteRequestDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} kind="report" targetId={report.id} name={`${report.milestoneName ?? "Free-form update"}, ${longDate(report.reportDate)}`} />
    </article>
  );
}

function FlagDialog({ open, onClose, reportId, author }: { open: boolean; onClose: () => void; reportId: string; author: string }) {
  const { teamId } = useTeam();
  const toast = useToast();
  const uid = useMe().data?.user?.id ?? "anon";
  const reasonDraft = useDraft(open ? draftKeys.flag(uid, reportId) : null, "");
  const reason = reasonDraft.value;
  const setReason = reasonDraft.setValue;
  const m = useMutation({
    mutationFn: () => call(client.teams[":teamId"].reports[":reportId"].flag.$post(rpc({ param: { teamId, reportId }, json: { reason } }))),
    onSuccess: () => {
      toast("Report flagged. A team admin will review it.");
      reasonDraft.clear();
      onClose();
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Flag this report"
      description={`Flag ${author}'s report if you think someone else wrote it for them. Admins see who flagged it and why.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={m.isPending} disabled={reason.trim().length < 5} onClick={() => m.mutate()}>
            Flag report
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <Field label="Reason" hint="At least 5 characters.">
          {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What makes you think this was marked by someone else?" maxLength={500} />}
        </Field>
      </div>
    </Modal>
  );
}