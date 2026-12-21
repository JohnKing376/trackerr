import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Lock, Plus, Share2, Trash2, Unlock } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { relativeTime, shortDate } from "@/lib/format";
import { Avatar, Badge, Button, ButtonLink, Card, EmptyState, Field, FormError, Input, PageHeader, Select, Skeleton, Textarea } from "@/components/ui";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

export default function Team() {
  const team = useTeamQuery(["team"], fetchers.team);
  const me = useMe().data!;
  return (
    <div className="space-y-6">
      <PageHeader
        title={team.data?.team.name ?? "Team"}
        description="Manage who's in your team, invitation links and team settings."
        actions={
          me.user!.canCreateTeams && (
            <ButtonLink to="/app/welcome" variant="secondary">
              <Plus className="size-4" /> Create another team
            </ButtonLink>
          )
        }
      />
      <Invites />
      <Members />
      <TeamSettings />
      <DangerZone />
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {done ? "Copied" : "Copy"}
    </Button>
  );
}

function Invites() {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useTeamQuery(["invites"], fetchers.invites);
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [expires, setExpires] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [revoke, setRevoke] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["team", teamId, "invites"] });

  const create = useMutation({
    mutationFn: () =>
      call(
        client.teams[":teamId"].invites.$post(rpc({
          param: { teamId },
          json: { label: label || undefined, expiresInDays: expires ? Number(expires) : null, maxUses: maxUses ? Number(maxUses) : null },
        })),
      ),
    onSuccess: () => {
      toast("Invitation link created.");
      setOpen(false);
      setLabel("");
      setExpires("");
      setMaxUses("");
      refresh();
    },
  });
  const del = useMutation({
    mutationFn: (inviteId: string) => call(client.teams[":teamId"].invites[":inviteId"].$delete({ param: { teamId, inviteId } })),
    onSuccess: () => {
      toast("Link turned off. It can't be used to join any more.");
      setRevoke(null);
      refresh();
    },
  });

  const tone = { active: "success", revoked: "neutral", expired: "warning", used_up: "neutral" } as const;
  const statusLabel = { active: "Active", revoked: "Turned off", expired: "Expired", used_up: "Used up" } as const;

  return (
    <Card as="section">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">Invitation links</h2>
          <p className="text-sm text-muted">The only way to join this team. Anyone with an active link can join as a member.</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="size-3.5" /> New link
        </Button>
      </div>
      {q.isLoading ? (
        <Skeleton className="m-5 h-16" />
      ) : !q.data?.length ? (
        <EmptyState title="No invitation links yet" body="Create a link and share it with the people you want in this team." />
      ) : (
        <ul className="divide-y divide-line">
          {q.data.map((inv) => (
            <li key={inv.id} className="flex flex-col gap-3 px-5 py-3.5 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{inv.label || "Invitation link"}</span>
                  <Badge tone={tone[inv.status as keyof typeof tone]}>{statusLabel[inv.status as keyof typeof statusLabel]}</Badge>
                </div>
                <code className="mt-1 block truncate font-mono text-xs text-muted">{inv.url}</code>
                <p className="mt-0.5 text-xs text-faint">
                  {inv.uses} joined{inv.maxUses ? ` of ${inv.maxUses}` : ""} / created {relativeTime(inv.createdAt)}
                  {inv.expiresAt ? ` / expires ${new Date(inv.expiresAt).toLocaleDateString()}` : " / no expiry"}
                </p>
              </div>
              {inv.status === "active" && (
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={inv.url} />
                  {typeof navigator.share === "function" && (
                    <Button size="sm" variant="secondary" onClick={() => navigator.share({ title: "Join my Trackerr team", url: inv.url }).catch(() => {})}>
                      <Share2 className="size-3.5" /> Share
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setRevoke(inv.id)}>
                    Turn off
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New invitation link"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => create.mutate()} loading={create.isPending}>
              Create link
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormError message={create.error ? errorMessage(create.error) : null} />
          <Field label="Label" optional hint="Only admins see this, e.g. where you shared it.">
            {(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="WhatsApp group" maxLength={60} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Expires after" optional>
              {(p) => (
                <Select {...p} value={expires} onChange={(e) => setExpires(e.target.value)}>
                  <option value="">Never</option>
                  <option value="1">1 day</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                </Select>
              )}
            </Field>
            <Field label="Max people" optional>
              {(p) => <Input {...p} type="number" min={1} max={1000} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="No limit" />}
            </Field>
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={!!revoke}
        onClose={() => setRevoke(null)}
        onConfirm={() => revoke && del.mutate(revoke)}
        loading={del.isPending}
        tone="danger"
        title="Turn off this link?"
        body="Nobody new will be able to join with it. People who already joined stay in the team."
        confirmLabel="Turn off link"
      />
    </Card>
  );
}

function Members() {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useTeamQuery(["team"], fetchers.team);
  const lift = useMutation({
    mutationFn: (userId: string) => call(client.teams[":teamId"].members[":userId"].lockout.$delete({ param: { teamId, userId } })),
    onSuccess: () => {
      toast("Lockout lifted.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
    },
  });
  return (
    <Card as="section">
      <h2 className="border-b border-line px-5 py-3.5 text-[15px] font-semibold">
        Members <span className="font-mono text-sm font-normal text-muted">{q.data?.members.length ?? ""}</span>
      </h2>
      {q.isLoading ? (
        <Skeleton className="m-5 h-24" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th scope="col" className="py-2.5 pl-5 font-medium">Name</th>
                <th scope="col" className="py-2.5 font-medium">Role</th>
                <th scope="col" className="py-2.5 font-medium">Joined</th>
                <th scope="col" className="py-2.5 text-right font-medium">Streak</th>
                <th scope="col" className="py-2.5 pr-5 text-right font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {q.data?.members.map((m) => {
                const locked = m.lockedWeek && q.data && m.lockedWeek <= q.data.now.date;
                return (
                  <tr key={m.userId}>
                    <td className="py-3 pl-5">
                      <Link to={`/app/members/${m.userId}`} className="flex items-center gap-2.5 hover:underline">
                        <Avatar name={m.name} size={28} />
                        <span>
                          <span className="block font-medium">{m.name}</span>
                          <span className="block text-xs text-muted">{m.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="py-3">{m.role === "admin" ? <Badge tone="brand">Admin</Badge> : <span className="text-muted">Member</span>}</td>
                    <td className="py-3 font-mono text-xs text-muted tabular">{shortDate(m.joinedOn)}</td>
                    <td className="py-3 text-right font-mono tabular">{m.currentStreak}</td>
                    <td className="py-3 pr-5 text-right">
                      {locked ? (
                        <Button size="sm" variant="secondary" loading={lift.isPending} onClick={() => lift.mutate(m.userId)}>
                          <Unlock className="size-3.5" /> Lift lockout
                        </Button>
                      ) : null}
                      {locked && <Lock className="sr-only" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const zones = (() => {
  try {
    return (Intl as any).supportedValuesOf("timeZone") as string[];
  } catch {
    return ["Africa/Lagos", "UTC"];
  }
})();

function TeamSettings() {
  const { teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useTeamQuery(["team"], fetchers.team);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [timezone, setTimezone] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  useEffect(() => {
    if (!q.data) return;
    setName(q.data.team.name ?? "");
    setDescription(q.data.team.description ?? "");
    setTimezone(q.data.team.timezone ?? "");
    setMeetingLink(q.data.team.meetingLink ?? "");
  }, [q.data]);
  const save = useMutation({
    mutationFn: () =>
      call(client.teams[":teamId"].$patch(rpc({ param: { teamId }, json: { name, description: description || null, timezone, meetingLink: meetingLink.trim() || null } }))),
    onSuccess: () => {
      toast("Team settings saved.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
  return (
    <Card as="section" className="p-5">
      <h2 className="text-[15px] font-semibold">Team settings</h2>
      <form
        className="mt-4 grid max-w-2xl gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="md:col-span-2">
          <FormError message={save.error ? errorMessage(save.error) : null} />
        </div>
        <Field label="Team name">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />}</Field>
        <Field label="Timezone" hint="Reports lock at 08:00 the next morning in this timezone.">
          {(p) => (
            <Select {...p} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="md:col-span-2">
          <Field label="Description" optional>
            {(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-20" maxLength={280} />}
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Weekly review call link" optional hint="Google Meet or Zoom. Shown on the weekly review page.">
            {(p) => <Input {...p} type="url" value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} placeholder="https://meet.google.com/…" />}
          </Field>
        </div>
        <div>
          <Button type="submit" loading={save.isPending}>
            Save settings
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Deletes the whole team for everyone. Name must be typed to confirm. */
function DangerZone() {
  const { teamId, team } = useTeam();
  const qc = useQueryClient();
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const members = useTeamQuery(["team"], fetchers.team).data?.members.length ?? 0;
  const del = useMutation({
    mutationFn: () => call(client.teams[":teamId"].$delete(rpc({ param: { teamId }, query: { confirm: typed.trim() } }))),
    onSuccess: async () => {
      // Refresh the team list first so the provider falls back to the next team (or onboarding if none left).
      await qc.refetchQueries({ queryKey: ["me"] });
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === "team" && q.queryKey[1] === teamId });
      toast("Team deleted.");
      nav("/app/dashboard", { replace: true });
    },
  });
  const close = () => {
    setOpen(false);
    setTyped("");
  };
  return (
    <Card as="section" className="border-danger/30 p-5">
      <h2 className="text-[15px] font-semibold text-danger">Delete team</h2>
      <p className="mt-1 max-w-2xl break-words text-sm text-muted">
        Permanently deletes <strong className="text-ink">{team?.name}</strong> for everyone: its invitation links, and every member's milestones and entries in it. This can't be undone.
      </p>
      <Button variant="danger" className="mt-4" onClick={() => setOpen(true)}>
        <Trash2 className="size-4" /> Delete team
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Delete this team?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" loading={del.isPending} disabled={typed.trim() !== team?.name.trim()} onClick={() => del.mutate()}>
              Delete team
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormError message={del.error ? errorMessage(del.error) : null} />
          <p className="text-sm text-muted">
            This deletes <strong className="text-ink">{team?.name}</strong> for all {members} {members === 1 ? "member" : "members"}, with every milestone, report, reaction and question in it. There's no undo and no backup.
          </p>
          <Field label={`Type the team name, ${team?.name}, to confirm`} hint="Type it out; pasting is turned off here.">
            {(p) => (
              <Input
                {...p}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onPaste={(e) => e.preventDefault()}
                onDrop={(e) => e.preventDefault()}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={team?.name}
              />
            )}
          </Field>
        </div>
      </Modal>
    </Card>
  );
}