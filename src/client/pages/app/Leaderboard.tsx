import { useState } from "react";
import { Link } from "react-router-dom";
import { Flame } from "lucide-react";
import { fetchers, useTeamQuery } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/format";
import { Avatar, Card, EmptyState, PageHeader, Skeleton, Tabs } from "@/components/ui";

const medal = ["bg-[#F5C542]/20 text-[#A57A00] dark:text-[#F5C542]", "bg-slate-300/30 text-slate-600 dark:text-slate-300", "bg-[#D08A4A]/20 text-[#9A5A1E] dark:text-[#E0A06A]"];

export default function Leaderboard() {
  const [board, setBoard] = useState<"thisWeek" | "allTime">("thisWeek");
  const q = useTeamQuery(["leaderboard"], fetchers.leaderboard);
  const rows = q.data?.[board] ?? [];
  const me = rows.find((r) => r.isMe);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Leaderboard"
        description={board === "thisWeek" ? `Days reported since Monday${q.data ? `, ${shortDate(q.data.weekStart)}` : ""}. Resets every Monday, so everyone starts level.` : "Total weekdays reported since each person joined the team."}
        actions={
          <Tabs
            value={board}
            onChange={setBoard}
            items={[
              { value: "thisWeek", label: "This week" },
              { value: "allTime", label: "All time" },
            ]}
          />
        }
      />
      {me && (
        <p className="mb-3 text-sm text-muted">
          You're <span className="font-semibold text-ink">#{me.rank}</span> of {rows.length} with{" "}
          <span className="font-mono font-semibold text-ink tabular">{board === "thisWeek" ? me.thisWeekDays : me.allTimeDays}</span> days.
        </p>
      )}
      <Card>
        {q.isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : !rows.length ? (
          <EmptyState title="No one here yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th scope="col" className="w-14 py-2.5 pl-4 font-medium sm:pl-5">
                  Rank
                </th>
                <th scope="col" className="py-2.5 font-medium">
                  Member
                </th>
                <th scope="col" className="py-2.5 text-right font-medium">
                  Days
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-medium sm:pr-5">
                  Streak
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const days = board === "thisWeek" ? r.thisWeekDays : r.allTimeDays;
                return (
                  <tr key={r.userId} className={cn(r.isMe && "bg-brand-soft/60")}>
                    <td className="py-3 pl-4 sm:pl-5">
                      <span className={cn("inline-flex size-7 items-center justify-center rounded-full font-mono text-[13px] font-semibold tabular", days > 0 && r.rank <= 3 ? medal[r.rank - 1] : "text-muted")}>{r.rank}</span>
                    </td>
                    <td className="py-3">
                      <Link to={r.isMe ? "/app/profile" : `/app/members/${r.userId}`} className="flex items-center gap-2.5 hover:underline">
                        <Avatar name={r.name} size={28} />
                        <span className="font-medium">
                          {r.name}
                          {r.isMe && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="py-3 text-right font-mono font-semibold tabular">
                      {days}
                      {board === "thisWeek" && <span className="font-normal text-faint">/5</span>}
                    </td>
                    <td className="py-3 pr-4 text-right sm:pr-5">
                      <span className={cn("inline-flex items-center gap-1 font-mono tabular", r.currentStreak > 0 ? "text-ink" : "text-faint")}>
                        <Flame className={cn("size-3.5", r.currentStreak > 0 ? "text-brand" : "")} />
                        {r.currentStreak}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted">A day counts when you report on at least one active milestone. Weekends don't count or break streaks.</p>
    </div>
  );
}
