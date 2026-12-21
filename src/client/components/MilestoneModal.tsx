import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarRange, Repeat } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { enqueue, isNetworkError, isOnline, newClientId } from "@/lib/offline";
import { localNow } from "@shared/dates";
import { draftKeys, useDraft } from "@/lib/drafts";
import { DraftStatusText, RestoredDraft } from "./DraftNotice";
import { cn } from "@/lib/cn";
import { Button, Field, FormError, Input, Textarea } from "./ui";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/Toast";

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function MilestoneModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const nav = useNavigate();
  const toast = useToast();
  const userId = useMe().data?.user?.id ?? "anon";
  const { team } = useTeam();
  const blank = useMemo(() => ({ type: "duration" as "duration" | "daily", name: "", description: "", startDate: localToday(), endDate: "" }), []);
  const draft = useDraft(open ? draftKeys.milestone(userId, teamId) : null, blank);
  const { type, name, description, startDate, endDate } = draft.value;
  const set = (patch: Partial<typeof blank>) => draft.setValue((p) => ({ ...p, ...patch }));
  const setType = (v: typeof blank.type) => set({ type: v });
  const setName = (v: string) => set({ name: v });
  const setDescription = (v: string) => set({ description: v });
  const setStart = (v: string) => set({ startDate: v });
  const setEnd = (v: string) => set({ endDate: v });
  const reset = () => draft.discard();

  const payload = () =>
    type === "duration"
      ? { type, name: name.trim(), description: description.trim() || undefined, startDate, endDate }
      : { type, name: name.trim(), description: description.trim() || undefined, startDate };

  const saveOffline = async () => {
    const today = localNow(new Date(), team?.timezone ?? "Africa/Lagos").date;
    if (type === "duration" && endDate < today) throw new Error("The deadline can't be in the past.");
    await enqueue({ clientId: newClientId(), userId, teamId, kind: "milestone", capturedAt: Date.now(), data: payload() });
    return { offline: true as const };
  };

  const m = useMutation({
    mutationFn: async () => {
      if (!isOnline()) return saveOffline();
      try {
        return await call(client.teams[":teamId"].milestones.$post(rpc({ param: { teamId }, json: payload() })));
      } catch (e) {
        if (isNetworkError(e)) return saveOffline();
        throw e;
      }
    },
    onSuccess: (r) => {
      reset();
      onClose();
      if ("offline" in r) {
        toast("Milestone saved offline. You can report on it now; it syncs when you're back online.");
        return;
      }
      toast("Milestone created.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      nav(`/app/milestones/${r.id}`);
    },
  });

  const valid = name.trim().length >= 2 && (type === "daily" || (endDate && endDate >= startDate));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New milestone"
      description="Set a goal for yourself. Only you can report on it."
      footer={
        <>
          <span className="mr-auto self-center">
            <DraftStatusText status={draft.status} />
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="milestone-form" loading={m.isPending} disabled={!valid}>
            Create milestone
          </Button>
        </>
      }
    >
      <form
        id="milestone-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) m.mutate();
        }}
      >
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <RestoredDraft show={draft.restored} onDiscard={draft.discard} label="We brought back the milestone you were setting up." />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Type</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { v: "duration", title: "Duration", body: "Has a start and a deadline", Icon: CalendarRange },
                { v: "daily", title: "Daily", body: "Ongoing, no end date", Icon: Repeat },
              ] as const
            ).map((o) => (
              <label
                key={o.v}
                className={cn(
                  "flex cursor-pointer gap-2.5 rounded-md border p-3 transition-colors",
                  type === o.v ? "border-brand bg-brand-soft" : "border-line-strong hover:bg-surface-2",
                )}
              >
                <input type="radio" name="type" value={o.v} checked={type === o.v} onChange={() => setType(o.v)} className="sr-only" />
                <o.Icon className={cn("mt-0.5 size-4 shrink-0", type === o.v ? "text-brand" : "text-muted")} />
                <span>
                  <span className="block text-sm font-medium">{o.title}</span>
                  <span className="block text-xs text-muted">{o.body}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Name">
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder={type === "duration" ? "Complete CSC 335" : "Practice data structures"} maxLength={100} autoFocus />}
        </Field>
        <Field label="Description" optional>
          {(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does done look like?" className="min-h-20" maxLength={1000} />}
        </Field>
        <div className={cn("grid gap-3", type === "duration" && "sm:grid-cols-2")}>
          <Field label="Start date">{(p) => <Input {...p} type="date" value={startDate} onChange={(e) => setStart(e.target.value)} />}</Field>
          {type === "duration" && (
            <Field label="Deadline" hint="You can extend it once, before it passes." error={endDate && endDate < startDate ? "Must be on or after the start date." : null}>
              {(p) => <Input {...p} type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} required />}
            </Field>
          )}
        </div>
      </form>
    </Modal>
  );
}
