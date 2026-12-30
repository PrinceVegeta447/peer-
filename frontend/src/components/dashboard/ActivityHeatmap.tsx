import { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DailyActivityPoint } from "@/types/gamification";

interface ActivityHeatmapProps {
  data: DailyActivityPoint[];
}

const LEVEL_CLASSES = [
  "bg-[var(--surface-muted)] border-[var(--border)]",
  "bg-indigo-200 border-indigo-300/60 dark:bg-indigo-950 dark:border-indigo-800/70",
  "bg-indigo-400 border-indigo-500/60 dark:bg-indigo-800 dark:border-indigo-600/70",
  "bg-indigo-600 border-indigo-700/60 dark:bg-indigo-500 dark:border-indigo-400/70",
  "bg-violet-600 border-violet-700/60 dark:bg-violet-400 dark:border-violet-300/70",
] as const;

const DAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

function formatDateLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getMonthShort(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: "short",
    timeZone: "UTC",
  });
}

export function ActivityHeatmap({ data }: ActivityHeatmapProps) {
  const [hovered, setHovered] = useState<DailyActivityPoint | null>(null);

  // Align cells into Monday-based columns (weeks)
  const { columns, monthHeaders, totalSessions, totalXp } = useMemo(() => {
    if (data.length === 0) {
      return {
        columns: [] as Array<Array<DailyActivityPoint | null>>,
        monthHeaders: [] as Array<{ colIdx: number; label: string }>,
        totalSessions: 0,
        totalXp: 0,
      };
    }

    const first = data[0];
    const [y, m, d] = first.date.split("-").map(Number);
    // JS getUTCDay(): Sun=0..Sat=6 -> Mon=0..Sun=6
    const leadingPad = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;

    const padded: Array<DailyActivityPoint | null> = [
      ...Array.from({ length: leadingPad }, () => null),
      ...data,
    ];
    while (padded.length % 7 !== 0) {
      padded.push(null);
    }

    const cols: Array<Array<DailyActivityPoint | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      cols.push(padded.slice(i, i + 7));
    }

    const months: Array<{ colIdx: number; label: string }> = [];
    let lastMonth = "";
    cols.forEach((col, colIdx) => {
      const firstReal = col.find((c) => c !== null);
      if (!firstReal) return;
      const monthLabel = getMonthShort(firstReal.date);
      if (monthLabel !== lastMonth) {
        months.push({ colIdx, label: monthLabel });
        lastMonth = monthLabel;
      }
    });

    return {
      columns: cols,
      monthHeaders: months,
      totalSessions: data.reduce((acc, p) => acc + p.sessions, 0),
      totalXp: data.reduce((acc, p) => acc + p.xp, 0),
    };
  }, [data]);

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
            <CalendarDays className="h-4 w-4 text-[var(--primary)]" />
            Learning Consistency (Last 12 Weeks)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted-fg)]">
            {totalSessions} completed {totalSessions === 1 ? "session" : "sessions"} · {totalXp} XP
            earned
          </p>
        </div>

        {/* Active Hover Summary */}
        <div className="min-h-[24px] text-xs text-[var(--muted-fg)]">
          {hovered ? (
            <span className="font-medium text-[var(--fg)]">
              {formatDateLabel(hovered.date)}:{" "}
              {hovered.sessions > 0 || hovered.xp > 0 ? (
                <>
                  {hovered.minutes > 0 ? `${hovered.minutes}m · ` : ""}
                  {hovered.sessions > 0
                    ? `${hovered.sessions} session${hovered.sessions === 1 ? "" : "s"} · `
                    : ""}
                  {hovered.xp} XP
                </>
              ) : (
                "No activity"
              )}
            </span>
          ) : (
            <span>Hover a day for details</span>
          )}
        </div>
      </div>

      {/* Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex min-w-full flex-col gap-1.5">
          {/* Month headers */}
          <div className="flex gap-1.5 pl-8">
            {columns.map((_, colIdx) => {
              const mh = monthHeaders.find((m) => m.colIdx === colIdx);
              return (
                <div key={colIdx} className="w-4 shrink-0 text-[10px] font-medium text-[var(--muted-fg)]">
                  {mh ? mh.label : ""}
                </div>
              );
            })}
          </div>

          {/* Rows with weekday labels */}
          <div className="flex gap-1.5">
            <div className="flex w-6 shrink-0 flex-col gap-1.5">
              {DAY_LABELS.map((lbl, idx) => (
                <span
                  key={idx}
                  className="flex h-4 items-center text-[9px] font-medium text-[var(--muted-fg)]"
                >
                  {lbl}
                </span>
              ))}
            </div>

            <div className="flex gap-1.5" role="grid" aria-label="12-week learning activity heatmap">
              {columns.map((col, colIdx) => (
                <div key={colIdx} className="flex flex-col gap-1.5" role="row">
                  {col.map((cell, rowIdx) => {
                    if (!cell) {
                      return <div key={rowIdx} className="h-4 w-4 shrink-0" aria-hidden="true" />;
                    }
                    const level = Math.max(0, Math.min(4, cell.level));
                    const label = `${formatDateLabel(cell.date)}: ${cell.minutes} min, ${cell.sessions} sessions, ${cell.xp} XP`;
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        onMouseEnter={() => setHovered(cell)}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered(cell)}
                        onBlur={() => setHovered(null)}
                        aria-label={label}
                        className={cn(
                          "h-4 w-4 shrink-0 rounded-[4px] border transition-transform hover:scale-115 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer",
                          LEVEL_CLASSES[level]
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-1.5 text-[10px] font-medium text-[var(--muted-fg)]">
        <span>Less</span>
        {LEVEL_CLASSES.map((cls, i) => (
          <span key={i} className={cn("h-3 w-3 rounded-[3px] border", cls)} aria-hidden="true" />
        ))}
        <span>More</span>
      </div>
    </Card>
  );
}
