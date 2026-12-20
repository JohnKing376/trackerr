import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Card } from "./ui";

export function StatCard({ label, value, unit, icon, hint, accent, animate }: { label: string; value: number | string; unit?: string; icon?: ReactNode; hint?: ReactNode; accent?: boolean; animate?: boolean }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-[13px] text-muted">
        {label}
        {icon && <span className={cn(accent ? "text-brand" : "text-faint")}>{icon}</span>}
      </div>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className={cn("font-mono text-[28px] leading-none font-semibold tracking-tight tabular", accent && "text-brand-ink", animate && "animate-pop inline-block")}>{value}</span>
        {unit && <span className="text-sm text-muted">{unit}</span>}
      </p>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
