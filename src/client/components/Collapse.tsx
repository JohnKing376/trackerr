import type { ReactNode, TransitionEvent } from "react";
import { cn } from "@/lib/cn";

/**
 * Exit animation for list items: slides out to the right and fades, then
 * folds its height to zero so the items below move up smoothly.
 */
export function Leaving({ leaving, onDone, children, as: As = "div", className }: { leaving: boolean; onDone?: () => void; children: ReactNode; as?: "div" | "li"; className?: string }) {
  const onEnd = (e: TransitionEvent) => {
    if (leaving && e.target === e.currentTarget && e.propertyName === "grid-template-rows") onDone?.();
  };
  return (
    <As
      onTransitionEnd={onEnd}
      className={cn("grid transition-[grid-template-rows] duration-300 ease-in-out", leaving ? "grid-rows-[0fr] delay-300" : "grid-rows-[1fr]", className)}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={cn("transition-[translate,opacity] duration-300 ease-in", leaving ? "translate-x-16 opacity-0" : "translate-x-0 opacity-100")}>{children}</div>
      </div>
    </As>
  );
}
