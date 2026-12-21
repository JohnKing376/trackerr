import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Moon, Sun, Trash2 } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { useMe, useTeam } from "@/lib/session";
import { fetchers } from "@/lib/queries";
import { applyTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/cn";
import { Badge, Button, Card, Field, FormError, Input, PageHeader } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card as="section" className="grid gap-5 p-5 md:grid-cols-[220px_minmax(0,1fr)]">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      <div className="min-w-0 max-w-md space-y-4">{children}</div>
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

export default function Settings() {
  const me = useMe().data!;
  const u = me.user!;
  const { team, teamId } = useTeam();
  const qc = useQueryClient();
  const toast = useToast();
  const integrations = useQuery({ queryKey: ["integrations"], queryFn: fetchers.integrations });

  const [name, setName] = useState(u.name);
  const [timezone, setTimezone] = useState(u.timezone ?? "");
  const [phone, setPhone] = useState(u.whatsappNumber ?? "");
  const [optIn, setOptIn] = useState(u.whatsappOptIn);
  const [inApp, setInApp] = useState(u.notifyInApp);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    setName(u.name);
    setTimezone(u.timezone ?? "");
  }, [u.name, u.timezone]);

  const save = useMutation({
    mutationFn: (json: { name?: string; timezone?: string | null; whatsappNumber?: string | null; whatsappOptIn?: boolean; theme?: Theme; notifyInApp?: boolean }) => call(client.me.$patch(rpc({ json }))),
    onSuccess: (data) => {
      qc.setQueryData(["me"], data);
      toast("Settings saved.");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  const reset = useMutation({
    mutationFn: () => call(client.teams[":teamId"]["my-data"].$delete({ param: { teamId } })),
    onSuccess: (r) => {
      setConfirmReset(false);
      toast("requested" in r ? "Some of it covers days that have locked, so your teammates have to approve first. We've asked them. Track it in Team activity." : "Your milestones and entries were deleted.");
      qc.invalidateQueries({ queryKey: ["team", teamId] });
    },
    onError: (e) => {
      setConfirmReset(false);
      toast(errorMessage(e), "error");
    },
  });

  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const pw = useMutation({
    mutationFn: () => call(client.auth["change-password"].$post(rpc({ json: { currentPassword: cur, newPassword: next } }))),
    onSuccess: () => {
      setCur("");
      setNext("");
      toast("Password changed.");
    },
  });

  const setTheme = (t: Theme) => {
    applyTheme(t);
    save.mutate({ theme: t });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" />

      <Section title="Profile" description="How your name appears to your teams.">
        <Field label="Full name">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}</Field>
        <Field label="Email" hint="Contact your admin to change your email.">
          {(p) => <Input {...p} value={u.email} disabled />}
        </Field>
        <Field label="Your timezone" optional hint="Used for your all-teams activity graph. Report locking follows each team's timezone.">
          {(p) => (
            <Input {...p} list="tz-list" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Africa/Lagos" />
          )}
        </Field>
        <datalist id="tz-list">
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
        <Button loading={save.isPending} onClick={() => save.mutate({ name, timezone: timezone || null })}>
          Save profile
        </Button>
      </Section>

      <Section title="Appearance">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
          {(
            [
              { v: "system", label: "System", Icon: Monitor },
              { v: "light", label: "Light", Icon: Sun },
              { v: "dark", label: "Dark", Icon: Moon },
            ] as const
          ).map((o) => (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={u.theme === o.v}
              onClick={() => setTheme(o.v)}
              className={cn("flex flex-col items-center gap-1.5 rounded-md border p-3 text-sm", u.theme === o.v ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong hover:bg-surface-2")}
            >
              <o.Icon className="size-4" />
              {o.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Notifications" description="Choose how Trackerr reaches you.">
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-0.5 size-4 accent-[#6D5EF5]" checked={inApp} onChange={(e) => {
            setInApp(e.target.checked);
            save.mutate({ notifyInApp: e.target.checked });
          }} />
          <span className="text-sm">
            <span className="font-medium">In-app notifications</span>
            <span className="block text-muted">Reactions, questions, deadlines and team updates in the bell menu.</span>
          </span>
        </label>
        <div className="rounded-md border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">WhatsApp evening reminder</p>
            {integrations.data && (integrations.data.whatsapp ? <Badge tone="success">Available</Badge> : <Badge>Not set up yet</Badge>)}
          </div>
          <p className="mt-1 text-sm text-muted">
            A message at {integrations.data ? `${integrations.data.reminderHour}:00` : "7pm"} on weekdays if you haven't reported yet. One per team per day at most.
          </p>
          {integrations.data && !integrations.data.whatsapp && (
            <p className="mt-2 text-xs text-muted">WhatsApp sending isn't configured on this Trackerr yet, so no messages will go out. You can still save your number.</p>
          )}
          <div className="mt-3 space-y-3">
            <Field label="WhatsApp number" hint="International format, e.g. +2348012345678.">
              {(p) => <Input {...p} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234…" />}
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[#6D5EF5]" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
              Send me evening reminders
            </label>
            <Button variant="secondary" loading={save.isPending} onClick={() => save.mutate({ whatsappNumber: phone.trim() || null, whatsappOptIn: optIn && !!phone.trim() })}>
              Save WhatsApp settings
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Password">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            pw.mutate();
          }}
        >
          <FormError message={pw.error ? errorMessage(pw.error) : null} />
          <Field label="Current password">{(p) => <Input {...p} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />}</Field>
          <Field label="New password" hint="At least 8 characters.">
            {(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />}
          </Field>
          <Button type="submit" variant="secondary" loading={pw.isPending}>
            Change password
          </Button>
        </form>
      </Section>

      {team && (
        <Section title="Reset my data" description={`Wipe everything you've logged in ${team.name}.`}>
          <p className="break-words text-sm text-muted">
            Deletes all your milestones and daily entries in <strong className="text-ink">{team.name}</strong>, including the reactions and questions on them. Your account, your other teams and other members' data aren't touched. If any of it covers a day that has locked, reported or skipped, every other member of the team has to approve first. This can't be undone.
          </p>
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            <Trash2 className="size-4" /> Reset my data
          </Button>
        </Section>
      )}
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => reset.mutate()}
        loading={reset.isPending}
        tone="danger"
        title="Delete all your milestones and entries?"
        body={`Everything you've logged in ${team?.name ?? "this team"} is permanently deleted.`}
        confirmLabel="Reset everything"
      />
    </div>
  );
}