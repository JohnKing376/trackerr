import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CloudOff, RefreshCw, X } from "lucide-react";
import { useMe } from "@/lib/session";
import { dismiss, isOnline, syncNow, useOfflineQueue, useOnline, type QueuedItem } from "@/lib/offline";
import { cn } from "@/lib/cn";
import { longDate, relativeTime } from "@/lib/format";
import { Button } from "./ui";
import { useToast } from "./ui/Toast";

function label(i: QueuedItem) {
  if (i.kind === "milestone") return `New milestone: ${String(i.data.name)}`;
  return `Report for ${longDate(String(i.data.date))}`;
}

/** Keeps the offline queue syncing, and shows its state in the top bar. */
export function SyncStatus() {
  const userId = useMe().data?.user?.id;
  const online = useOnline();
  const { items, syncing } = useOfflineQueue(userId);
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pending = items.filter((i) => i.status === "pending");
  const rejected = items.filter((i) => i.status === "rejected");

  // Sync when we come back online, on load, when the tab returns, and every 20s while items wait.
  useEffect(() => {
    if (!userId) return;
    const run = async () => {
      const n = await syncNow(userId, () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "team" }));
      if (n) toast(`${n} offline ${n === 1 ? "entry" : "entries"} synced.`);
    };
    void run();
    const onVis = () => document.visibilityState === "visible" && void run();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVis);
    const id = setInterval(() => isOnline() && void run(), 20_000);
    return () => {
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(id);
    };
  }, [userId, qc, toast]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  if (online && !items.length) return null;

  const tone = rejected.length ? "danger" : pending.length ? "warning" : "neutral";
  const text = rejected.length
    ? `${rejected.length} couldn't sync`
    : syncing
      ? "Syncing…"
      : pending.length
        ? `${pending.length} waiting to sync`
        : "Offline";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium",
          tone === "danger" && "border-danger/30 bg-danger-soft text-danger",
          tone === "warning" && "border-warning/40 bg-warning-soft text-amber-700 dark:text-warning",
          tone === "neutral" && "border-line bg-surface-2 text-muted",
        )}
      >
        {rejected.length ? <AlertCircle className="size-3.5" /> : syncing ? <RefreshCw className="size-3.5 animate-spin" /> : <CloudOff className="size-3.5" />}
        {!online && (pending.length || rejected.length) ? `Offline · ${text}` : text}
      </button>
      {open && (
        <div className="animate-rise absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-lg border border-line bg-surface shadow-[0_16px_40px_-12px_rgb(16_24_39/0.3)]">
          <div className="border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">{online ? "Offline entries" : "You're offline"}</p>
            <p className="mt-0.5 text-xs text-muted">
              {online
                ? "Entries you made offline sync automatically, judged by when you wrote them."
                : "You can still write today's reports and create milestones. They sync when you're back online."}
            </p>
          </div>
          {items.length ? (
            <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto">
              {items.map((i) => (
                <li key={i.clientId} className="flex items-start gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="break-words">{label(i)}</p>
                    <p className="text-xs text-faint">Written {relativeTime(i.capturedAt)}</p>
                    {i.status === "rejected" && <p className="mt-1 text-xs text-danger">{i.reason}</p>}
                  </div>
                  {i.status === "rejected" ? (
                    <button type="button" className="text-faint hover:text-ink" onClick={() => dismiss(i.clientId)} aria-label="Dismiss">
                      <X className="size-4" />
                    </button>
                  ) : (
                    <span className="shrink-0 text-xs text-amber-700 dark:text-warning">{syncing ? "Syncing" : "Waiting"}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-muted">Nothing waiting.</p>
          )}
          {online && pending.length > 0 && userId && (
            <div className="border-t border-line p-3">
              <Button size="sm" variant="secondary" className="w-full" loading={syncing} onClick={() => syncNow(userId, () => qc.invalidateQueries())}>
                Sync now
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
