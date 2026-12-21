import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { selectTeam } from "@/lib/session";
import { draftKeys, useDraft } from "@/lib/drafts";
import { Button, ButtonLink, Field, FormError, Input, Skeleton } from "@/components/ui";
import { AuthLayout } from "./AuthLayout";

export function Invite() {
  const { token = "" } = useParams();
  const qc = useQueryClient();
  const nav = useNavigate();
  const info = useQuery({ queryKey: ["invite", token], queryFn: () => call(client.invites[":token"].$get({ param: { token } })), retry: false });
  // Name and email are autosaved; the password never is.
  const draft = useDraft(draftKeys.inviteSignup(token), { name: "", email: "" });
  const { name, email } = draft.value;
  const setName = (v: string) => draft.setValue((p) => ({ ...p, name: v }));
  const setEmail = (v: string) => draft.setValue((p) => ({ ...p, email: v }));
  const [password, setPassword] = useState("");

  const finish = async (teamId: string) => {
    draft.clear();
    selectTeam(teamId);
    await qc.invalidateQueries({ queryKey: ["me"] });
    nav("/app/dashboard", { replace: true });
  };
  const accept = useMutation({ mutationFn: () => call(client.invites[":token"].accept.$post({ param: { token } })), onSuccess: (r) => finish(r.teamId) });
  const signup = useMutation({
    mutationFn: () => call(client.invites[":token"].signup.$post(rpc({ param: { token }, json: { name, email, password } }))),
    onSuccess: (r) => finish(r.teamId),
  });

  if (info.isLoading)
    return (
      <AuthLayout title="Checking your invitation">
        <Skeleton className="h-24 w-full" />
      </AuthLayout>
    );
  if (info.error)
    return (
      <AuthLayout title="This invitation can't be used" subtitle={errorMessage(info.error)}>
        <p className="text-sm text-muted">Ask your team admin for a new link.</p>
        <ButtonLink to="/" variant="secondary" className="mt-5">
          Go to Trackerr
        </ButtonLink>
      </AuthLayout>
    );

  const d = info.data!;
  return (
    <AuthLayout title={`Join ${d.team.name}`} subtitle="You've been invited to a Trackerr team. Members set their own milestones and report on them every weekday.">
      <div className="mb-6 flex items-center gap-3 rounded-lg border border-line bg-surface p-4">
        <span className="flex size-10 items-center justify-center rounded-md bg-brand-soft text-brand">
          <Users className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-medium">{d.team.name}</p>
          {d.team.description && <p className="truncate text-sm text-muted">{d.team.description}</p>}
        </div>
      </div>

      {d.alreadyMember ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">You're already a member of this team.</p>
          <Button size="lg" className="w-full" onClick={() => finish(d.team.id)}>
            Open team dashboard
          </Button>
        </div>
      ) : d.signedInAs ? (
        <div className="space-y-4">
          <FormError message={accept.error ? errorMessage(accept.error) : null} />
          <p className="text-sm text-muted">
            Signed in as <strong className="text-ink">{d.signedInAs.email}</strong>.
          </p>
          <Button size="lg" className="w-full" loading={accept.isPending} onClick={() => accept.mutate()}>
            Join {d.team.name}
          </Button>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            signup.mutate();
          }}
        >
          <FormError message={signup.error ? errorMessage(signup.error) : null} />
          <Field label="Full name">{(p) => <Input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />}</Field>
          <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
          <Field label="Password" hint="At least 8 characters.">
            {(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={signup.isPending}>
            Create account and join
          </Button>
          <p className="text-center text-sm text-muted">
            Already have an account?{" "}
            <Link to={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} className="font-medium text-brand-ink hover:underline">
              Log in to join
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
