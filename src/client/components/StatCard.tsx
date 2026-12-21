import { useEffect, useState, type ReactNode } from "react";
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
        <span className={cn("font-mono text-[28px] leading-none font-semibold tracking-tight tabular", accent && "text-brand-ink", animate && "animate-pop inline-block")}>
          {typeof value === "number" ? <CountUp to={value} /> : value}
        </span>
        {unit && <span className="text-sm text-muted">{unit}</span>}
      </p>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

/** Counts from 0 to `to` over about half a second. Instant with reduced motion. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (to <= 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(to);
      return;
    }
    const start = performance.now();
    const dur = 600;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}
