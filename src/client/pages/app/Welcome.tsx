import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link2 } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useMe, selectTeam } from "@/lib/session";
import { draftKeys, useDraft } from "@/lib/drafts";
import { RestoredDraft } from "@/components/DraftNotice";
import { Button, Card, Field, FormError, Input, Textarea } from "@/components/ui";

const browserTz = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "Africa/Lagos";
  }
})();

export default function Welcome() {
  const me = useMe().data!;
  const qc = useQueryClient();
  const nav = useNavigate();
  const draft = useDraft(draftKeys.team(me.user!.id), { name: "", description: "" });
  const { name, description } = draft.value;
  const setName = (v: string) => draft.setValue((p) => ({ ...p, name: v }));
  const setDescription = (v: string) => draft.setValue((p) => ({ ...p, description: v }));
  const [created, setCreated] = useState<{ teamId: string; url: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const create = useMutation({
    mutationFn: async () => {
      const t = await call(client.teams.$post(rpc({ json: { name, description: description || undefined, timezone: browserTz } })));
      const inv = await call(client.teams[":teamId"].invites.$post(rpc({ param: { teamId: t.id }, json: {} })));
      return { teamId: t.id, url: inv.url, name };
    },
    onSuccess: async (r) => {
      selectTeam(r.teamId);
      draft.clear();
      await qc.invalidateQueries({ queryKey: ["me"] });
      setCreated(r);
    },
  });

  if (!me.user!.canCreateTeams && !me.teams.length) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <h1 className="text-xl font-semibold">You're not in a team yet</h1>
        <p className="mt-2 text-sm text-muted">Trackerr teams are invite-only. Ask your team admin for an invitation link, then open it while you're logged in.</p>
      </div>
    );
  }

  if (created) {
    const share = async () => {
      if (navigator.share) await navigator.share({ title: "Join my Trackerr team", url: created.url }).catch(() => {});
      else {
        await navigator.clipboard.writeText(created.url);
        setCopied(true);
      }
    };
    return (
      <div className="mx-auto max-w-xl py-6">
        <p className="text-sm font-medium text-success">Team created</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Now invite your people</h1>
        <p className="mt-2 text-sm text-muted">
          Anyone with this link can join <strong className="text-ink">{created.name}</strong>. Share it in your group chat. You can turn it off or make new links from Team & invites.
        </p>
        <Card className="mt-6 p-4">
          <div className="flex items-center gap-2">
            <Link2 className="size-4 shrink-0 text-muted" />
            <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{created.url}</code>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(created.url);
                setCopied(true);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
            <Button variant="secondary" onClick={share}>
              Share link
            </Button>
          </div>
        </Card>
        <ol className="mt-8 space-y-3 text-sm">
          {[
            "Share the link. People create an account and land in your team.",
            "Everyone, you included, sets their own milestones with deadlines.",
            "Each weekday, members write what they did. The team sees it.",
          ].map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-xs text-muted">{i + 1}</span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
        <Button size="lg" className="mt-8" onClick={() => nav("/app/milestones?new=1")}>
          Set your first milestone
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg py-6">
      <h1 className="text-2xl font-semibold tracking-tight">{me.teams.length ? "Create another team" : `Welcome, ${me.user!.name.split(" ")[0]}`}</h1>
      <p className="mt-2 text-sm text-muted">A team is a private group, like a study group or a cohort. Only people you invite can join.</p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <FormError message={create.error ? errorMessage(create.error) : null} />
        <RestoredDraft show={draft.restored} onDiscard={draft.discard} />
        <Field label="Team name">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Learn" required minLength={2} maxLength={60} autoFocus />}</Field>
        <Field label="Description" optional>
          {(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="300 level CS study group" className="min-h-20" maxLength={280} />}
        </Field>
        <p className="text-xs text-muted">
          Reports lock at 08:00 the next morning in <span className="font-mono">{browserTz}</span>. You can change the timezone later.
        </p>
        <Button type="submit" size="lg" loading={create.isPending} disabled={name.trim().length < 2}>
          Create team
        </Button>
      </form>
    </div>
  );
}
