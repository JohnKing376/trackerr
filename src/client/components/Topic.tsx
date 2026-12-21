import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ExternalLink, Flame, PenLine } from "lucide-react";
import { call, client, errorMessage, rpc } from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { useDraft } from "@/lib/drafts";
import type { TopicView } from "@/lib/queries";
import { shortDate, plural } from "@/lib/format";
import { Avatar, Badge, Button, Card, Field, FormError, Input, Textarea } from "./ui";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/Toast";
import { DraftStatusText, RestoredDraft } from "./DraftNotice";
import { ReportCard } from "./ReportCard";

/** The week's shared topic: who's hosting, the question, and your note. */
export function TopicCard({ topic, showNotes = false, compact = false }: { topic: TopicView; showNotes?: boolean; compact?: boolean }) {
  const [setting, setSetting] = useState(false);
  const [writing, setWriting] = useState(false);
  const others = topic.notes.filter((n) => !topic.myNote || n.id !== topic.myNote.id);

  return (
    <Card as="section">
      <div className="p-5">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <BookOpen className="size-4 text-brand" />
          <span>
            Weekly topic, <span className="font-mono tabular">{shortDate(topic.weekStart)} – {shortDate(topic.weekEnd)}</span>
          </span>
          {!topic.isOpen && <Badge>Closed</Badge>}
        </div>

        {topic.title ? (
          <>
            <h2 className="mt-2 text-xl font-semibold tracking-tight break-words">
              {compact ? (
                <Link to={`/app/topics/${topic.id}`} className="hover:text-brand-ink">
                  {topic.title}
                </Link>
              ) : (
                topic.title
              )}
            </h2>
            {topic.prompt && <p className="mt-1.5 text-[15px] leading-relaxed break-words text-muted">{topic.prompt}</p>}
            {topic.link && (
              <a href={topic.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-brand-ink hover:underline">
                <ExternalLink className="size-3.5 shrink-0" />
                <span className="truncate">{topic.link.replace(/^https?:\/\//, "")}</span>
              </a>
            )}
          </>
        ) : (
          <p className="mt-2 text-[15px] text-muted">
            {topic.isHost ? "You're hosting this week. Pick something everyone can explore from their own field." : `Waiting for ${topic.hostName ?? "the host"} to pick this week's topic.`}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[13px] text-muted">
            {topic.hostName && <Avatar name={topic.hostName} size={20} />}
            <span>
              Hosted by <span className="text-ink">{topic.isHost ? "you" : topic.hostName ?? "nobody"}</span> / {plural(topic.notes.length, "note")} / open until {topic.locksAt}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            {topic.canEdit && (
              <Button size="sm" variant={topic.title ? "ghost" : "primary"} onClick={() => setSetting(true)}>
                {topic.title ? "Edit topic" : "Set the topic"}
              </Button>
            )}
            {topic.title && topic.isOpen && (
              <Button size="sm" variant={topic.myNote ? "secondary" : "primary"} onClick={() => setWriting(true)}>
                <PenLine className="size-3.5" /> {topic.myNote ? "Edit your note" : "Add your note"}
              </Button>
            )}
          </div>
        </div>
        {topic.title && topic.isOpen && !topic.myNote && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
            <Flame className="size-3.5 text-brand" /> Optional. Posting a note on a weekday counts toward your streak.
          </p>
        )}
      </div>

      {showNotes && topic.notes.length > 0 && (
        <div className="divide-y divide-line border-t border-line">
          {topic.myNote && <ReportCard report={topic.myNote} />}
          {others.map((n) => (
            <ReportCard key={n.id} report={n} />
          ))}
        </div>
      )}
      {compact && topic.notes.length > 0 && (
        <Link to={`/app/topics/${topic.id}`} className="block border-t border-line px-5 py-2.5 text-[13px] font-medium text-brand-ink hover:bg-surface-2">
          Read {plural(topic.notes.length, "note")}
        </Link>
      )}

      <SetTopicModal open={setting} onClose={() => setSetting(false)} topic={topic} />
      <NoteModal open={writing} onClose={() => setWriting(false)} topic={topic} />
    </Card>
  );
}

function SetTopicModal({ open, onClose, topic }: { open: boolean; onClose: () => void; topic: TopicView }) {
  const { teamId } = useTeam();
  const uid = useMe().data?.user?.id ?? "anon";
  const qc = useQueryClient();
  const toast = useToast();
  const draft = useDraft(open ? `${uid}:topic:${topic.id}` : null, { title: topic.title ?? "", prompt: topic.prompt ?? "", link: topic.link ?? "" });
  const v = draft.value;
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => draft.setValue((p) => ({ ...p, [k]: e.target.value }));
  const m = useMutation({
    mutationFn: () =>
      call(
        client.teams[":teamId"].topics[":id"].$patch(
          rpc({ param: { teamId, id: topic.id }, json: { title: v.title, prompt: v.prompt.trim() || null, link: v.link.trim() || null } }),
        ),
      ),
    onSuccess: () => {
      draft.clear();
      toast(topic.title ? "Topic updated." : "Topic set. Your team has been told.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      onClose();
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={topic.title ? "Edit this week's topic" : "Set this week's topic"}
      description="Something everyone can explore from their own field of study."
      footer={
        <>
          <span className="mr-auto self-center">
            <DraftStatusText status={draft.status} />
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} disabled={v.title.trim().length < 3}>
            {topic.title ? "Save topic" : "Set topic"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <RestoredDraft show={draft.restored} onDiscard={draft.discard} />
        <Field label="Topic">{(p) => <Input {...p} value={v.title} onChange={set("title")} placeholder="How does encryption actually work?" maxLength={120} autoFocus />}</Field>
        <Field label="Guiding question" optional>
          {(p) => <Textarea {...p} value={v.prompt} onChange={set("prompt")} placeholder="Where does it show up in your field?" className="min-h-20" maxLength={1000} />}
        </Field>
        <Field label="Starter link" optional>
          {(p) => <Input {...p} type="url" value={v.link} onChange={set("link")} placeholder="https://" />}
        </Field>
      </div>
    </Modal>
  );
}

function NoteModal({ open, onClose, topic }: { open: boolean; onClose: () => void; topic: TopicView }) {
  const { teamId } = useTeam();
  const uid = useMe().data?.user?.id ?? "anon";
  const qc = useQueryClient();
  const toast = useToast();
  const draft = useDraft(open ? `${uid}:topic-note:${topic.id}` : null, topic.myNote?.body ?? "");
  const m = useMutation({
    mutationFn: () => call(client.teams[":teamId"].topics[":id"].note.$put(rpc({ param: { teamId, id: topic.id }, json: { body: draft.value } }))),
    onSuccess: (r) => {
      draft.clear();
      toast(r.created ? "Note posted." : "Note updated.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      onClose();
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={topic.title ?? "Your note"}
      description={topic.prompt ?? undefined}
      size="lg"
      footer={
        <>
          <span className="mr-auto self-center">
            <DraftStatusText status={draft.status} />
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} disabled={draft.value.trim().length < 3}>
            {topic.myNote ? "Update note" : "Post note"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <RestoredDraft show={draft.restored} onDiscard={draft.discard} />
        <label htmlFor="topic-note" className="sr-only">
          Your note
        </label>
        <Textarea
          id="topic-note"
          autoFocus
          value={draft.value}
          onChange={(e) => draft.setValue(e.target.value)}
          placeholder="What did you learn, and how does it connect to what you study?"
          className="min-h-56 text-[15px]"
          maxLength={4000}
        />
        <p className="text-xs text-muted">Editable until {topic.locksAt}. Your team can react and ask questions.</p>
      </div>
    </Modal>
  );
}
