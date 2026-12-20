/**
 * Product previews for the marketing page. Built from the same UI pieces as
 * the app, filled with clearly-labelled sample data.
 */
import type { ReactNode } from "react";
import { CheckCircle2, Flame, HandHeart, MessageCircleQuestion, NotebookPen, PartyPopper, ThumbsUp, Target, CalendarCheck, Trophy } from "lucide-react";
import { addDays, weekStart } from "@shared/dates";
import { cn } from "@/lib/cn";
import { Avatar, Badge, ProgressBar } from "@/components/ui";
import { ContributionGraph } from "@/components/ContributionGraph";
import { LogoMark } from "@/components/Logo";

export const DEMO_TODAY = "2027-03-17"; // a Wednesday

/** Deterministic sample activity for the preview graph. */
export function demoGraph(weeks: number): Record<string, number> {
  const out: Record<string, number> = {};
  let seed = 7;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const start = addDays(weekStart(DEMO_TODAY), -(weeks - 1) * 7);
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    if (d > DEMO_TODAY) break;
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    const ramp = i / (weeks * 7);
    if (dow === 0 || dow === 6) {
      if (rand() > 0.9) out[d] = 1;
      continue;
    }
    const r = rand() + ramp * 0.5;
    if (r > 0.45) out[d] = r > 1.2 ? 4 : r > 0.95 ? 3 : r > 0.7 ? 2 : 1;
  }
  return out;
}

export function BrowserFrame({ children, className, url = "trackerr.app/app/dashboard" }: { children: ReactNode; className?: string; url?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-line-strong bg-surface shadow-[0_40px_80px_-30px_rgb(16_24_39/0.35),0_0_0_1px_rgb(16_24_39/0.02)]", className)}>
      <div className="flex items-center gap-3 border-b border-line bg-surface-2 px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
        </span>
        <span className="mx-auto w-full max-w-xs truncate rounded-md bg-surface px-3 py-1 text-center font-mono text-[11px] text-muted">{url}</span>
        <span className="w-10" />
      </div>
      {children}
    </div>
  );
}

const milestones = [
  { name: "Master Data Structures and Algorithms", due: "Apr 10", pct: 65, done: true },
  { name: "Complete Backend API", due: "Mar 28", pct: 80, done: true },
  { name: "Prepare for technical interviews", due: "May 2", pct: 40, done: false },
];

export function DemoDashboard() {
  return (
    <div className="flex min-h-0 text-left">
      <aside className="hidden w-48 shrink-0 border-r border-line p-3 md:block">
        <div className="mb-4 flex items-center gap-2 px-1 text-sm font-semibold">
          <LogoMark className="size-5" /> Trackerr
        </div>
        {[
          ["Dashboard", true],
          ["My milestones", false],
          ["Team activity", false],
          ["Leaderboard", false],
          ["Weekly review", false],
        ].map(([l, a]) => (
          <div key={l as string} className={cn("mb-0.5 rounded-md px-2 py-1.5 text-[12px] font-medium", a ? "bg-surface-2 text-ink" : "text-muted")}>
            {l}
          </div>
        ))}
      </aside>
      <div className="min-w-0 flex-1 p-4 sm:p-5">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[17px] font-semibold tracking-tight">Good morning, Alex.</p>
            <p className="text-[12px] text-muted">Here's where you stand today.</p>
          </div>
          <Badge tone="neutral" className="hidden sm:inline-flex">
            Sample data
          </Badge>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { l: "Current streak", v: "12", u: "days", accent: true, I: Flame },
            { l: "This week", v: "3", u: "/ 5", I: CalendarCheck },
            { l: "Active", v: "3", I: Target },
            { l: "Completed", v: "7", I: CheckCircle2 },
          ].map((s) => (
            <div key={s.l} className="rounded-lg border border-line p-3">
              <p className="flex items-center justify-between text-[11px] text-muted">
                {s.l} <s.I className={cn("size-3.5", s.accent ? "text-brand" : "text-faint")} />
              </p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular">
                <span className={s.accent ? "text-brand-ink" : ""}>{s.v}</span> {s.u && <span className="font-sans text-[11px] font-normal text-muted">{s.u}</span>}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_230px]">
          <div className="rounded-lg border border-line">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <p className="text-[13px] font-semibold">Today's reports</p>
              <Badge tone="brand">2/3 reported</Badge>
            </div>
            {milestones.map((m) => (
              <div key={m.name} className="flex items-center gap-3 border-b border-line px-3.5 py-2.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium">{m.name}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="w-full max-w-40">
                      <ProgressBar value={m.pct} />
                    </div>
                    <span className="font-mono text-[10.5px] text-muted tabular">{m.pct}%</span>
                    <span className="hidden font-mono text-[10.5px] text-faint sm:inline">Due {m.due}</span>
                  </div>
                </div>
                {m.done ? (
                  <Badge tone="success" dot>
                    Submitted
                  </Badge>
                ) : (
                  <span className="inline-flex h-7 items-center gap-1 rounded-md bg-brand px-2.5 text-[11.5px] font-medium text-white">
                    <NotebookPen className="size-3" /> Report
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <div className="rounded-lg border border-line p-3">
              <p className="mb-2 text-[12px] font-semibold">Your activity</p>
              <ContributionGraph days={demoGraph(14)} to={DEMO_TODAY} weeks={14} cell={9} gap={2} showLegend={false} />
            </div>
            <div className="rounded-lg border border-line p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold">
                <Trophy className="size-3.5 text-brand" /> This week
              </p>
              {[
                ["Sarah Okafor", 3],
                ["Alex Moreno", 3],
                ["Daniel Eze", 2],
              ].map(([n, d], i) => (
                <div key={n as string} className="flex items-center gap-2 py-1 text-[12px]">
                  <span className="w-3 font-mono text-muted">{i === 2 ? 3 : 1}</span>
                  <Avatar name={n as string} size={18} />
                  <span className="flex-1 truncate">{n}</span>
                  <span className="font-mono font-semibold tabular">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DemoReportFeed({ className }: { className?: string }) {
  return (
    <div className={cn("divide-y divide-line text-left", className)}>
      <div className="p-4">
        <div className="flex gap-3">
          <Avatar name="Alex Moreno" size={32} />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px]">
              <span className="font-medium">Alex Moreno</span> <span className="text-muted">reported on</span> <span className="font-medium text-brand-ink">Backend Engineering</span>
            </p>
            <p className="font-mono text-[11px] text-faint">Wed, Mar 17 / 2h ago</p>
            <p className="mt-2 text-[14px] leading-relaxed">I implemented the authentication middleware and finished the refresh-token flow.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft px-2.5 text-xs font-medium text-brand-ink">
                <PartyPopper className="size-3.5" /> 2
              </span>
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-xs text-muted">
                <HandHeart className="size-3.5" /> 1
              </span>
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-xs text-muted">
                <ThumbsUp className="size-3.5" />
              </span>
            </div>
            <p className="mt-2 text-xs text-muted">Sarah Okafor reacted with encouragement</p>
            <div className="mt-3 border-l-2 border-line pl-3">
              <div className="flex items-start gap-2 text-[13px]">
                <Avatar name="Daniel Eze" size={20} />
                <p>
                  <span className="font-medium">Daniel Eze</span> <span className="text-muted">asked</span>
                  <span className="block">Did you finish the integration tests too?</span>
                </p>
              </div>
              <div className="mt-2 ml-7 text-[13px]">
                <span className="font-medium">Alex Moreno</span>
                <span className="block">Half of them. The rest go in tomorrow's report.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 bg-success-soft/40 px-4 py-3 text-[13px]">
        <span className="relative">
          <Avatar name="Sarah Okafor" size={28} />
          <CheckCircle2 className="absolute -right-1 -bottom-1 size-3.5 rounded-full bg-surface text-success" />
        </span>
        <p>
          <span className="font-medium">Sarah Okafor</span> completed <span className="font-medium text-brand-ink">CSC 335 revision</span>
        </p>
      </div>
      <div className="p-4">
        <div className="flex gap-3">
          <Avatar name="Daniel Eze" size={32} />
          <div>
            <p className="text-[13.5px]">
              <span className="font-medium">Daniel Eze</span> <span className="text-muted">reported on</span> <span className="font-medium text-brand-ink">System design</span>
            </p>
            <p className="mt-1.5 text-[14px] leading-relaxed">Read the chapter on consistent hashing and sketched a URL shortener with two read replicas.</p>
            <p className="mt-2 flex items-center gap-1 text-xs text-muted">
              <MessageCircleQuestion className="size-3.5" /> Ask a question
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DemoMilestones({ single }: { single?: boolean }) {
  return (
    <div className={cn("grid gap-2.5 p-4 text-left", !single && "sm:grid-cols-2")}>
      {[
        { n: "Complete CSC 335", r: "Jan 1 – Jan 10", p: 70, s: "Active" },
        { n: "System design prep", r: "Daily since Jan 2", p: 85, s: "Active" },
        { n: "Ship portfolio API", r: "Jan 1 – Jan 15", p: 100, s: "Completed" },
        { n: "Read Clean Architecture", r: "Dec 1 – Dec 20", p: 45, s: "Failed" },
      ].map((m) => (
        <div key={m.n} className="rounded-lg border border-line p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{m.n}</p>
              <p className="font-mono text-[11px] text-muted">{m.r}</p>
            </div>
            <Badge tone={m.s === "Completed" ? "success" : m.s === "Failed" ? "danger" : "brand"} dot>
              {m.s}
            </Badge>
          </div>
          <div className="mt-3">
            <ProgressBar value={m.p} tone={m.s === "Completed" ? "success" : m.s === "Failed" ? "danger" : "brand"} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DemoReportModal() {
  return (
    <div className="p-4 text-left">
      <div className="rounded-lg border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <p className="text-[14px] font-semibold">Complete Backend API</p>
          <p className="font-mono text-[11px] text-muted">Wed, Mar 17 / editable until Thu 08:00</p>
        </div>
        <div className="p-4">
          <div className="min-h-28 rounded-md border border-brand bg-surface px-3 py-2.5 text-[14px] leading-relaxed ring-3 ring-brand/15">
            Wrote the pagination for the reports endpoint and added indexes for the team feed query. Response time dropped from 300ms to 40ms.
            <span className="ml-0.5 inline-block h-4 w-px translate-y-0.5 animate-pulse bg-ink" />
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-muted">
            <span>Be specific. Your team reads this.</span>
            <span className="font-mono">132/2000</span>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-4 py-2.5">
          <span className="inline-flex h-8 items-center rounded-md border border-line-strong px-3 text-[12.5px] font-medium">Cancel</span>
          <span className="inline-flex h-8 items-center rounded-md bg-brand px-3 text-[12.5px] font-medium text-white">Submit report</span>
        </div>
      </div>
    </div>
  );
}

export function DemoLeaderboard() {
  const rows = [
    ["Sarah Okafor", 64, 18],
    ["Alex Moreno", 61, 12],
    ["Daniel Eze", 52, 4],
    ["Tobi Adeyemi", 47, 9],
    ["Mina Park", 30, 0],
  ] as const;
  return (
    <div className="p-4 text-left">
      <div className="mb-3 inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-[12px]">
        <span className="rounded-[5px] px-2.5 py-1 text-muted">This week</span>
        <span className="rounded-[5px] bg-surface px-2.5 py-1 font-medium shadow-sm">All time</span>
      </div>
      <table className="w-full text-[13px]">
        <tbody className="divide-y divide-line">
          {rows.map(([n, d, s], i) => (
            <tr key={n} className={n === "Alex Moreno" ? "bg-brand-soft/60" : ""}>
              <td className="w-10 py-2 pl-2 font-mono text-muted">{i + 1}</td>
              <td className="py-2">
                <span className="flex items-center gap-2">
                  <Avatar name={n} size={22} /> {n}
                </span>
              </td>
              <td className="py-2 text-right font-mono font-semibold tabular">{d}</td>
              <td className="py-2 pr-2 text-right font-mono text-muted tabular">
                <Flame className="inline size-3 text-brand" /> {s}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DemoGraph() {
  return (
    <div className="p-5 text-left">
      <p className="mb-3 text-[13px] font-semibold">Alex's activity</p>
      <ContributionGraph days={demoGraph(53)} to={DEMO_TODAY} />
    </div>
  );
}
