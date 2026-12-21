import { Check, History } from "lucide-react";
import type { DraftStatus } from "@/lib/drafts";

/** "Draft saved" indicator, and a banner when unsaved work was brought back. */
export function DraftStatusText({ status }: { status: DraftStatus }) {
  if (status === "idle") return null;
  return (
    <span aria-live="polite" className="inline-flex items-center gap-1 text-xs text-muted">
      {status === "saving" ? "Saving draft…" : (
        <>
          <Check className="size-3" /> Draft saved
        </>
      )}
    </span>
  );
}

export function RestoredDraft({ show, onDiscard, label = "We brought back what you were typing before." }: { show: boolean; onDiscard: () => void; label?: string }) {
  if (!show) return null;
  return (
    <div role="status" className="flex items-center justify-between gap-3 rounded-md border border-brand/25 bg-brand-soft px-3 py-2 text-[13px] text-brand-ink">
      <span className="flex items-center gap-2">
        <History className="size-3.5 shrink-0" /> {label}
      </span>
      <button type="button" onClick={onDiscard} className="shrink-0 font-medium underline-offset-2 hover:underline">
        Discard
      </button>
    </div>
  );
}
