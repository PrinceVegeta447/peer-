import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { LearningSessionItem } from "@/types/session";

interface SessionCalendarViewProps {
  sessions: LearningSessionItem[];
}

export function SessionCalendarView({ sessions }: SessionCalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayWeekday = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, LearningSessionItem[]>();
    for (const s of sessions) {
      const dt = new Date(s.scheduled_at);
      if (dt.getFullYear() === year && dt.getMonth() === month) {
        const key = String(dt.getDate());
        map.set(key, [...(map.get(key) ?? []), s]);
      }
    }
    return map;
  }, [sessions, year, month]);

  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const cells = Array.from({ length: firstDayWeekday + daysInMonth }, (_, i) =>
    i < firstDayWeekday ? null : i - firstDayWeekday + 1
  );

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
        <h2 className="text-sm font-semibold text-[var(--fg)]">{monthLabel}</h2>
        <div className="flex gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-muted)]/50 text-center text-[11px] font-medium text-[var(--muted-fg)]">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day} className="py-2">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((day, idx) => {
          const daySessions = day ? sessionsByDay.get(String(day)) ?? [] : [];
          return (
            <div
              key={idx}
              className="min-h-[86px] border-b border-r border-[var(--border)] p-1.5 last:border-r-0"
            >
              {day && (
                <>
                  <span className="text-[11px] font-medium text-[var(--muted-fg)]">{day}</span>
                  <div className="mt-1 space-y-1">
                    {daySessions.map((s) => (
                      <Link
                        key={s.id}
                        to={`/sessions/${s.id}`}
                        className="block truncate rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--primary)] hover:opacity-80"
                        title={s.title}
                      >
                        {new Date(s.scheduled_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        {s.title}
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
