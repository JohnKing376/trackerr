import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, isWeekday, weekStart } from "@shared/dates";
import { cn } from "@/lib/cn";
import { longDate, plural } from "@/lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const levelClass = ["bg-g0", "bg-g1", "bg-g2", "bg-g3", "bg-g4"];
const level = (n: number) => (n <= 0 ? 0 : n >= 4 ? 4 : n);

/**
 * GitHub-style grid: one column per week (Mon → Sun), one square per day,
 * shaded by number of reports. Built only from real report counts.
 */
export function ContributionGraph({
  days,
  to,
  weeks = 53,
  cell = 11,
  gap = 3,
  showLegend = true,
  className,
}: {
  days: Record<string, number>;
  to: string;
  weeks?: number;
  cell?: number;
  gap?: number;
  showLegend?: boolean;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ day: string; n: number; x: number; y: number } | null>(null);

  const columns = useMemo(() => {
    const start = addDays(weekStart(to), -(weeks - 1) * 7);
    return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  }, [to, weeks]);

  const monthLabels = useMemo(() => {
    const out: { col: number; label: string }[] = [];
    let last = -1;
    columns.forEach((col, i) => {
      const m = Number(col[0].slice(5, 7)) - 1;
      if (m !== last) {
        if (i < columns.length - 2 || out.length === 0) out.push({ col: i, label: MONTHS[m] });
        last = m;
      }
    });
    // Drop a label that would collide with the next one (partial first month).
    return out.filter((m, i) => !out[i + 1] || out[i + 1].col - m.col >= 3);
  }, [columns]);

  const total = Object.values(days).reduce((a, b) => a + b, 0);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [columns]);

  const step = cell + gap;
  const labelW = 28;

  return (
    <div className={cn("relative", className)}>
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div className="relative" style={{ width: labelW + columns.length * step, height: 16 + 7 * step }}>
          {monthLabels.map((m) => (
            <span key={m.col} className="absolute top-0 text-[11px] text-muted" style={{ left: labelW + m.col * step }}>
              {m.label}
            </span>
          ))}
          {["Mon", "Wed", "Fri"].map((d, i) => (
            <span key={d} className="absolute left-0 text-[10.5px] leading-none text-muted" style={{ top: 16 + (i * 2) * step + 1 }}>
              {d}
            </span>
          ))}
          <div className="absolute flex" style={{ left: labelW, top: 16, gap }} onMouseLeave={() => setHover(null)}>
            {columns.map((col, ci) => (
              <div key={ci} className="graph-col flex flex-col" style={{ gap, animationDelay: `${ci * 14}ms` }}>
                {col.map((day) => {
                  const future = day > to;
                  const n = days[day] ?? 0;
                  return (
                    <span
                      key={day}
                      role="img"
                      aria-label={future ? undefined : `${longDate(day)}: ${plural(n, "report")}`}
                      tabIndex={future ? -1 : 0}
                      onMouseEnter={(e) => !future && setHover({ day, n, x: e.currentTarget.offsetLeft + ci * 0, y: 0 })}
                      onFocus={() => !future && setHover({ day, n, x: 0, y: 0 })}
                      className={cn(
                        "block rounded-[2px] outline-offset-1",
                        future ? "bg-transparent" : levelClass[level(n)],
                        !future && n === 0 && !isWeekday(day) && "opacity-60",
                      )}
                      style={{ width: cell, height: cell }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted">
        <span className="min-h-4 tabular">
          {hover ? (
            <>
              <span className="font-medium text-ink">{plural(hover.n, "report")}</span> on {longDate(hover.day)}
            </>
          ) : (
            <>{plural(total, "report")} in the last year</>
          )}
        </span>
        {showLegend && (
          <span className="flex items-center gap-1">
            Less
            {levelClass.map((c) => (
              <span key={c} className={cn("inline-block rounded-[2px]", c)} style={{ width: 10, height: 10 }} />
            ))}
            More
          </span>
        )}
      </div>
    </div>
  );
}
