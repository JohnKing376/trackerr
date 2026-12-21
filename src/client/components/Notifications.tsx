import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { call, client } from "@/lib/api";
import { fetchers } from "@/lib/queries";
import { useMe } from "@/lib/session";
import { cn } from "@/lib/cn";
import { relativeTime, shortDate } from "@/lib/format";
import { EmptyState } from "./ui";

type N = Awaited<ReturnType<typeof fetchers.notifications>>[number];

export function notificationText(n: N): string {
  const d = n.data as Record<string, any>;
  switch (n.kind) {
    case "member_joined":
      return `${d.name} joined ${n.teamName ?? "your team"}.`;
    case "report_submitted":
      return `${d.from} submitted a report for ${shortDate(d.date)}.`;
    case "reaction":
      return `${d.from} reacted to your report (${d.kind}).`;
    case "question":
      return `${d.from} asked about your report: "${d.preview}"`;
    case "reply":
      return `${d.from} replied: "${d.preview}"`;
    case "milestone_extended":
      return `${d.owner} extended "${d.name}" from ${shortDate(d.from)} to ${shortDate(d.to)}.`;
    case "milestone_completed":
      return `${d.owner} completed "${d.name}".`;
    case "milestone_failed":
      return `"${d.name}" by ${d.owner} missed its ${shortDate(d.deadline)} deadline and was marked Failed.`;
    case "report_flagged":
      return `${d.by} flagged a report for review.`;
    case "lockout_applied":
      return `You're locked out of reporting in ${d.team} until Monday.${d.note ? ` Reason: ${d.note}` : ""}`;
    case "deletion_requested":
      return `${d.from} asked the team to approve deleting "${d.title}". Your vote is needed.`;
    case "deletion_approved":
      return `Your team approved deleting "${d.title}". It's been deleted.`;
    case "deletion_rejected":
      return `Your request to delete "${d.title}" was rejected.${d.note ? ` "${d.note}"` : ""} Nothing was deleted.`;
    case "topic_host":
      return `You're hosting this week's topic in ${n.teamName ?? "your team"}. Pick something everyone can explore.`;
    case "topic_set":
      return `${d.by} set this week's topic: "${d.title}".`;
    case "topic_note":
      return `${d.from} posted a note on "${d.title}".`;
    default:
      return "New activity.";
  }
}

export function NotificationsButton() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = useMe().data?.unreadNotifications ?? 0;
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["notifications"], queryFn: fetchers.notifications, enabled: open });
  const readAll = useMutation({
    mutationFn: () => call(client.me.notifications["read-all"].$post()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open && unread > 0) readAll.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        className="relative inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white tabular">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="animate-rise absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-lg border border-line bg-surface shadow-[0_16px_40px_-12px_rgb(16_24_39/0.3)]">
          <div className="border-b border-line px-4 py-2.5 text-sm font-semibold">Notifications</div>
          <div className="max-h-[60vh] overflow-y-auto">
            {list.isLoading ? (
              <p className="p-4 text-sm text-muted">Loading…</p>
            ) : !list.data?.length ? (
              <EmptyState title="You're all caught up" body="Reactions, questions and team updates show up here." />
            ) : (
              <ul className="divide-y divide-line">
                {list.data.map((n) => (
                  <li key={n.id} className={cn("px-4 py-3 text-sm", !n.readAt && "bg-brand-soft/50")}>
                    <p className="text-ink">{notificationText(n)}</p>
                    <p className="mt-0.5 text-xs text-faint">
                      {n.teamName && <>{n.teamName} / </>}
                      {relativeTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
