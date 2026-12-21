import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, BellRing, CalendarCheck, CalendarClock, Code2, Eye, Flame, GraduationCap, LayoutGrid, Menu, MessageCircle, NotebookPen, RotateCcw, Target, Trophy, Users, X, BriefcaseBusiness, HeartHandshake } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { Reveal } from "@/components/Reveal";
import { useMe } from "@/lib/session";
import { cn } from "@/lib/cn";
import { BrowserFrame, DemoDashboard, DemoGraph, DemoLeaderboard, DemoMilestones, DemoReportFeed, DemoReportModal } from "./landing/demo";

const navLinks = [
  { href: "#product", label: "Product" },
  { href: "#how", label: "How it works" },
  { href: "#teams", label: "For teams" },
  { href: "#features", label: "Features" },
];

function Nav() {
  const [open, setOpen] = useState(false);
  const me = useMe();
  const signedIn = !!me.data;
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" aria-label="Trackerr home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {navLinks.map((l) => (
            <a key={l.href} href={l.href} className="text-sm text-muted transition-colors hover:text-ink">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {signedIn ? (
            <ButtonLink to="/app/dashboard">Open dashboard</ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost">
                Log in
              </ButtonLink>
              <ButtonLink to="/signup">Get started</ButtonLink>
            </>
          )}
        </div>
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-md text-ink md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-canvas px-5 pt-2 pb-5 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {navLinks.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b border-line py-3.5 text-[15px] font-medium">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {signedIn ? (
              <ButtonLink to="/app/dashboard" size="lg" className="col-span-2">
                Open dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/login" variant="secondary" size="lg">
                  Log in
                </ButtonLink>
                <ButtonLink to="/signup" size="lg">
                  Get started
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/** At least one screen tall (below the sticky nav) from tablet up, content centred. */
const FULL = "md:flex md:min-h-[calc(100dvh-4rem)] md:flex-col md:justify-center";

function Section({ id, className, children }: { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-16 px-5 py-20 sm:py-28", FULL, className)}>
      <div className="mx-auto w-full max-w-6xl">{children}</div>
    </section>
  );
}

function H2({ children, sub, center }: { children: React.ReactNode; sub?: React.ReactNode; center?: boolean }) {
  return (
    <Reveal className={cn("max-w-2xl", center && "mx-auto text-center")}>
      <h2 className="text-[30px] leading-[1.1] font-semibold tracking-[-0.025em] text-balance sm:text-[40px]">{children}</h2>
      {sub && <p className="mt-4 text-[17px] leading-relaxed text-muted text-pretty">{sub}</p>}
    </Reveal>
  );
}

export function Landing() {
  return (
    // overflow-x-clip: elements sliding in from the sides mustn't widen the page on phones.
    <div className="min-h-dvh overflow-x-clip bg-canvas text-ink">
      <Nav />
      <main>
        {/* Hero */}
        <section className={cn("relative overflow-hidden px-5 pt-16 pb-10 sm:pt-24", FULL)}>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[linear-gradient(to_right,var(--line)_1px,transparent_1px),linear-gradient(to_bottom,var(--line)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)] bg-[size:44px_44px] opacity-60" />
          <div className="relative mx-auto max-w-6xl">
            <div className="max-w-3xl">
              <Reveal>
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-medium tracking-[0.04em] text-muted">
                <span className="size-1.5 rounded-full bg-brand" /> TEAM ACCOUNTABILITY, MADE SIMPLE
              </p>
              </Reveal>
              <Reveal delay={90}>
              <h1 className="mt-6 text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-[68px]">Big goals are easier when someone is watching.</h1>
              </Reveal>
              <Reveal delay={180}>
              <p className="mt-6 max-w-xl text-[18px] leading-relaxed text-muted text-pretty">
                Set meaningful milestones, show up every day and share your progress with people who keep you accountable. Trackerr turns individual goals into visible team progress.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink to="/signup" size="lg">
                  Get started
                </ButtonLink>
                <a href="#how" className="inline-flex h-11 items-center rounded-md border border-line-strong bg-surface px-5 text-[15px] font-medium hover:bg-surface-2">
                  See how it works
                </a>
              </div>
              <p className="mt-5 text-sm text-muted">Your goals. Your deadlines. Your team's accountability.</p>
              </Reveal>
            </div>
            <div id="product" className="mt-16 scroll-mt-24">
              <Reveal from="scale" delay={300}>
                <BrowserFrame>
                  <DemoDashboard />
                </BrowserFrame>
              </Reveal>
              <p className="mt-3 text-center text-xs text-faint">Product preview with sample data.</p>
            </div>
          </div>
        </section>

        {/* Problem → solution */}
        <Section>
          <H2 sub="Most goals don't fail on day one. They fade quietly, somewhere around week two, when nobody's checking.">Motivation fades. Accountability keeps you moving.</H2>
          <ul className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              {
                pI: CalendarClock,
                p: "Goals without deadlines",
                pb: "People set big goals but never decide when they'll be done, so there's always tomorrow.",
                I: Target,
                t: "Set meaningful milestones",
                b: "A goal, a start date and a deadline you choose. \"CSC 335 by January 10\" beats \"study more\".",
              },
              {
                pI: Eye,
                p: "Progress nobody sees",
                pb: "Working alone makes it easy to put things off. Nobody notices, so nothing changes.",
                I: NotebookPen,
                t: "Report what you actually accomplish",
                b: "Every weekday, a few honest sentences per milestone. Not a checkbox.",
              },
              {
                pI: RotateCcw,
                p: "Plans without follow-through",
                pb: "Plan, restart, abandon, repeat. The plan gets better every time. The progress doesn't.",
                I: Users,
                t: "Let your team keep you accountable",
                b: "Your team sees every update, reacts, and asks the question you were hoping nobody would.",
              },
            ].map((c, i) => (
              <Reveal as="li" key={c.t} delay={i * 110} className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
                <div className="bg-surface-2/60 px-6 pt-5 pb-6">
                  <p className="flex items-center gap-2 text-sm font-medium text-muted">
                    <c.pI className="size-4 shrink-0 text-faint" aria-hidden />
                    {c.p}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-faint">{c.pb}</p>
                </div>
                <div className="relative flex-1 border-t border-line px-6 pt-7 pb-6">
                  <span aria-hidden className="absolute -top-3.5 left-6 flex size-7 items-center justify-center rounded-full border border-line bg-surface text-brand">
                    <ArrowDown className="size-3.5" />
                  </span>
                  <h3 className="flex items-start gap-2 text-lg font-semibold tracking-tight">
                    <c.I className="mt-1 size-5 shrink-0 text-brand" aria-hidden />
                    {c.t}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{c.b}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </Section>

        {/* How it works */}
        <Section id="how" className="border-y border-line bg-surface">
          <H2>A simple system for getting things done.</H2>
          <ol className="mt-14 grid gap-10 lg:grid-cols-3 lg:gap-8">
            {[
              { t: "Set your milestones", b: "Choose what you want to achieve, describe it and set a deadline. Duration goals end; daily goals keep going.", v: <DemoMilestones single /> },
              { t: "Show up and report", b: "Every weekday, write a short update on what you did. You have until 08:00 the next morning.", v: <DemoReportModal /> },
              { t: "Grow together", b: "Teammates see your progress and encourage you. On weekends, the team reviews the week together.", v: <DemoLeaderboard /> },
            ].map((s, i) => (
              <Reveal as="li" key={s.t} delay={i * 140} className="flex flex-col">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-sm text-brand">{i + 1}</span>
                  <h3 className="text-lg font-semibold tracking-tight">{s.t}</h3>
                </div>
                <p className="mt-2 pl-6 text-[15px] leading-relaxed text-muted">{s.b}</p>
                <div className="mt-6 flex-1 overflow-hidden rounded-xl border border-line bg-canvas">
                  <div className="pointer-events-none origin-top-left scale-[0.92]" aria-hidden>
                    {s.v}
                  </div>
                </div>
              </Reveal>
            ))}
          </ol>
        </Section>

        {/* Features */}
        <Section id="features">
          <H2 sub="Nothing you'd need a manual for. Everything is built around one daily habit: writing down what you did.">Everything you need to stay accountable.</H2>
          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { I: Target, t: "Personal milestones", b: "Set your own goals and deadlines. Milestones belong to members, not admins. Nobody else can mark yours." },
              { I: NotebookPen, t: "Daily written reports", b: "Don't just check a box. Write what you actually did and let your teammates see it." },
              { I: Flame, t: "Consistency streaks", b: "Consecutive weekdays where you reported on at least one milestone. Weekends don't break it." },
              { I: Trophy, t: "Team leaderboards", b: "A weekly board that resets every Monday, and an all-time board for the long game." },
              { I: LayoutGrid, t: "Activity graph", b: "A contribution graph of your reporting history, one square per day." },
              { I: CalendarCheck, t: "Weekly reviews", b: "A weekend page that shows everyone's week, with a link to your Meet or Zoom call." },
              { I: MessageCircle, t: "Team accountability", b: "React to updates, ask questions, and flag a report that doesn't look right." },
              { I: BellRing, t: "WhatsApp reminders", b: "An evening nudge on WhatsApp if you haven't reported yet. Never more than one a day." },
            ].map((f, i) => (
              <Reveal key={f.t} delay={(i % 4) * 80}>
                <span className="flex size-9 items-center justify-center rounded-lg border border-line bg-surface">
                  <f.I className="size-[18px] text-brand" />
                </span>
                <h3 className="mt-4 font-semibold">{f.t}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{f.b}</p>
              </Reveal>
            ))}
          </div>
        </Section>

        {/* Showcase */}
        <Section className="border-t border-line bg-surface">
          <H2 center sub="Every screen below is the real interface, filled with sample data.">
            See it in practice.
          </H2>
          <div className="mt-16 space-y-20 sm:space-y-28 md:mt-0 md:space-y-0">
            {[
              { t: "Your dashboard, every morning", b: "Your streak, today's reports, upcoming deadlines and what your team did. One screen, no hunting.", v: <DemoDashboard />, url: "trackerr.app/app/dashboard" },
              { t: "Milestones you own", b: "Duration or daily. Extend a deadline once, before it passes, and the team sees it. Miss it, and it's marked Failed.", v: <DemoMilestones />, url: "trackerr.app/app/milestones" },
              { t: "Reporting takes a minute", b: "One text box per milestone. Edit it until 08:00 the next morning, then it locks for good.", v: <DemoReportModal />, url: "trackerr.app/app/dashboard" },
              { t: "A feed of real work", b: "Reports, reactions, questions and replies. Completed and failed milestones show up too.", v: <DemoReportFeed />, url: "trackerr.app/app/team/activity" },
              { t: "Friendly competition", b: "Ranked by days reported, with streaks beside them. The weekly board resets on Monday so newcomers can win.", v: <DemoLeaderboard />, url: "trackerr.app/app/team/leaderboard" },
              { t: "A year of showing up", b: "Every report you write fills in a square. Built from your real reports, never made up.", v: <DemoGraph />, url: "trackerr.app/app/profile" },
            ].map((s, i) => (
              <div key={s.t} className={cn("grid items-center gap-8 md:min-h-[calc(100dvh-4rem)] md:content-center md:py-16 lg:gap-14", i === 0 ? "lg:grid-cols-1" : "lg:grid-cols-[5fr_7fr]")}>
                <Reveal from={i === 0 ? "up" : i % 2 === 1 ? "right" : "left"} className={cn(i % 2 === 1 && "lg:order-2", i === 0 && "max-w-xl")}>
                  <h3 className="text-[24px] font-semibold tracking-tight">{s.t}</h3>
                  <p className="mt-3 text-[16px] leading-relaxed text-muted">{s.b}</p>
                </Reveal>
                <Reveal from={i === 0 ? "scale" : i % 2 === 1 ? "left" : "right"} delay={120} className={cn("min-w-0", i % 2 === 1 && "lg:order-1")}>
                  <BrowserFrame url={s.url}>
                    <div aria-hidden className="pointer-events-none">
                      {s.v}
                    </div>
                  </BrowserFrame>
                </Reveal>
              </div>
            ))}
          </div>
        </Section>

        {/* Audience */}
        <Section id="teams">
          <H2>Whatever you're working towards, don't work towards it alone.</H2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {[
              { I: GraduationCap, t: "Students and study groups", b: "Courses, exams, assignments and learning goals, with classmates who'll notice if you go quiet." },
              { I: Code2, t: "Developers and builders", b: "Learn a new stack, ship the side project, get better at the craft. In public, with your people." },
              { I: BriefcaseBusiness, t: "Interview prep groups", b: "DSA practice, system design, mock interviews and job applications, tracked daily until the offer." },
              { I: HeartHandshake, t: "Accountability communities", b: "A private space where people encourage each other to follow through, and mean it." },
            ].map((a, i) => (
              <Reveal key={a.t} from={i % 2 === 0 ? "left" : "right"} delay={Math.floor(i / 2) * 120} className="flex gap-4 rounded-xl border border-line bg-surface p-6">
                <a.I className="size-6 shrink-0 text-brand" />
                <div>
                  <h3 className="font-semibold">{a.t}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{a.b}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Section>

        {/* Social accountability */}
        <Section className="border-y border-line bg-surface">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <Reveal from="left">
              <H2 sub="Trackerr asks for a sentence or two about what you actually did. It's harder to fake progress when your teammates can ask about it.">Your progress shouldn't happen in silence.</H2>
              <ul className="mt-8 space-y-3 text-[15px]">
                {["Written updates, not empty check-ins", "Reactions and questions on every report", "Skipped milestones are visible to the team", "Flag a report that doesn't look right"].map((x) => (
                  <li key={x} className="flex items-center gap-3">
                    <span className="size-1.5 shrink-0 rounded-full bg-brand" />
                    {x}
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal from="right" delay={120} className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_30px_60px_-30px_rgb(16_24_39/0.3)]">
              <DemoReportFeed />
            </Reveal>
          </div>
        </Section>

        {/* Final CTA */}
        <section className={cn("px-5 py-24 sm:py-32", FULL)}>
          <Reveal from="scale" className="mx-auto max-w-4xl rounded-2xl bg-ink px-6 py-16 text-center text-canvas sm:px-12">
            <h2 className="text-[30px] leading-[1.1] font-semibold tracking-[-0.025em] text-balance sm:text-[44px]">You already know what you want to achieve. Now make it happen.</h2>
            <p className="mx-auto mt-5 max-w-lg text-[17px] text-canvas/70">Create your team, invite your people and start making visible progress.</p>
            <ButtonLink to="/signup" size="lg" className="mt-8">
              Start tracking your progress
            </ButtonLink>
            <p className="mt-4 text-sm text-canvas/60">No complicated setup. Just goals, progress and accountability.</p>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-12">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-sm text-muted">Set the goal. Show up. Make progress visible.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-2.5 text-sm sm:grid-cols-3">
            <a href="#product" className="text-muted hover:text-ink">Product</a>
            <a href="#features" className="text-muted hover:text-ink">Features</a>
            <a href="#how" className="text-muted hover:text-ink">How it works</a>
            <Link to="/login" className="text-muted hover:text-ink">Log in</Link>
            <Link to="/signup" className="text-muted hover:text-ink">Get started</Link>
            {/* Placeholders until real pages and contact details exist. */}
            <span className="text-faint" title="Placeholder — page not written yet">Privacy policy (coming soon)</span>
            <span className="text-faint" title="Placeholder — page not written yet">Terms of service (coming soon)</span>
            <span className="text-faint" title="Placeholder — contact details not set yet">Contact (coming soon)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
