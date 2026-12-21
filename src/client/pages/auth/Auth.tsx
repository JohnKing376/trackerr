import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { draftKeys, useDraft } from "@/lib/drafts";
import { call, client, errorMessage , rpc} from "@/lib/api";
import { Button, Field, FormError, Input } from "@/components/ui";
import { AuthLayout } from "./AuthLayout";

function useAfterAuth() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [params] = useSearchParams();
  return async (fallback = "/app/dashboard") => {
    await qc.invalidateQueries({ queryKey: ["me"] });
    const next = params.get("next");
    nav(next && /^\/(app|invite)\//.test(next) ? next : fallback, { replace: true });
  };
}

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const done = useAfterAuth();
  const m = useMutation({ mutationFn: () => call(client.auth.login.$post(rpc({ json: { email, password } }))), onSuccess: () => done() });
  return (
    <AuthLayout
      title="Log in to Trackerr"
      subtitle="Pick up where you left off."
      footer={
        <>
          New here? <Link to="/signup" className="font-medium text-brand-ink hover:underline">Create an account</Link>
          <span className="block mt-1.5">Joining a team? Open the invitation link your admin shared.</span>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          m.mutate();
        }}
      >
        <FormError message={m.error ? errorMessage(m.error) : null} />
        <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />}</Field>
        <Field label="Password">
          {(p) => <Input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />}
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] text-muted hover:text-ink">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}

export function Signup() {
  // Name and email are autosaved; the password never is.
  const draft = useDraft(draftKeys.signup(), { name: "", email: "" });
  const { name, email } = draft.value;
  const setName = (v: string) => draft.setValue((p) => ({ ...p, name: v }));
  const setEmail = (v: string) => draft.setValue((p) => ({ ...p, email: v }));
  const [password, setPassword] = useState("");
  const done = useAfterAuth();
  const cfg = useQuery({ queryKey: ["auth-config"], queryFn: () => call(client.auth.config.$get()) });
  const m = useMutation({
    mutationFn: () => call(client.auth.signup.$post(rpc({ json: { name, email, password } }))),
    onSuccess: () => {
      draft.clear();
      done("/app/welcome");
    },
  });
  return (
    <AuthLayout
      title="Create your team's space"
      subtitle="Sign up as a team admin. You'll create a team and invite people next."
      footer={
        <>
          Already have an account? <Link to="/login" className="font-medium text-brand-ink hover:underline">Log in</Link>
          <span className="mt-1.5 block">Been invited? Use the invitation link instead, so you land in the right team.</span>
        </>
      }
    >
      {cfg.data && !cfg.data.signupOpen ? (
        <FormError message="Sign-up is closed on this Trackerr. Ask a team admin for an invitation link." />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <FormError message={m.error ? errorMessage(m.error) : null} />
          <Field label="Full name">{(p) => <Input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />}</Field>
          <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
          <Field label="Password" hint="At least 8 characters.">
            {(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            Create account
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const m = useMutation({ mutationFn: () => call(client.auth["forgot-password"].$post(rpc({ json: { email } }))) });
  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a link to set a new one." footer={<Link to="/login" className="font-medium text-brand-ink hover:underline">Back to log in</Link>}>
      {m.isSuccess ? (
        <div className="space-y-3 rounded-lg border border-line bg-surface p-4 text-sm">
          <p>If an account exists for <strong>{email}</strong>, a reset link is on its way. It expires in one hour.</p>
          {m.data.devResetUrl && (
            <p className="text-muted">
              Development mode, no email provider: <a className="break-all font-medium text-brand-ink underline" href={m.data.devResetUrl}>open reset link</a>
            </p>
          )}
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <FormError message={m.error ? errorMessage(m.error) : null} />
          <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />}</Field>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const done = useAfterAuth();
  const m = useMutation({ mutationFn: () => call(client.auth["reset-password"].$post(rpc({ json: { token, password } }))), onSuccess: () => done() });
  const mismatch = confirm.length > 0 && confirm !== password;
  return (
    <AuthLayout title="Choose a new password" footer={<Link to="/login" className="font-medium text-brand-ink hover:underline">Back to log in</Link>}>
      {!token ? (
        <FormError message="This reset link is missing its token. Request a new one from the forgot-password page." />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!mismatch) m.mutate();
          }}
        >
          <FormError message={m.error ? errorMessage(m.error) : null} />
          <Field label="New password" hint="At least 8 characters.">
            {(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />}
          </Field>
          <Field label="Confirm password" error={mismatch ? "Passwords don't match." : null}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending} disabled={mismatch}>
            Set new password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
