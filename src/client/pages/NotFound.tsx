import { ButtonLink } from "@/components/ui";
import { Logo } from "@/components/Logo";

export function NotFound({ inApp }: { inApp?: boolean }) {
  return (
    <div className={inApp ? "py-16 text-center" : "flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center"}>
      {!inApp && <Logo />}
      <div>
        <p className="font-mono text-sm text-muted">404</p>
        <h1 className="mt-1 text-xl font-semibold">This page doesn't exist</h1>
        <p className="mt-1 text-sm text-muted">The link may be wrong, or the page was moved.</p>
      </div>
      <ButtonLink to={inApp ? "/app/dashboard" : "/"} variant="secondary" className={inApp ? "mt-6" : ""}>
        {inApp ? "Go to dashboard" : "Go home"}
      </ButtonLink>
    </div>
  );
}
