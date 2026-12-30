import { Link } from "react-router-dom";
import { Flame, Target, Trophy, CalendarCheck } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StreakGoalCardProps {
  currentStreak: number;
  longestStreak: number;
  activeDaysLast30: number;
  weeklyGoalHours: number;
  weeklyCompletedHours: number;
  weeklyProgressPct: number;
}

export function StreakGoalCard({
  currentStreak,
  longestStreak,
  activeDaysLast30,
  weeklyGoalHours,
  weeklyCompletedHours,
  weeklyProgressPct,
}: StreakGoalCardProps) {
  const goalMet = weeklyCompletedHours >= weeklyGoalHours && weeklyGoalHours > 0;
  const remainingHours = Math.max(0, Number((weeklyGoalHours - weeklyCompletedHours).toFixed(1)));

  return (
    <Card className="flex flex-col justify-between gap-5 p-6">
      {/* Streaks Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border",
              currentStreak > 0
                ? "border-amber-500/30 bg-amber-500/10 text-amber-500"
                : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted-fg)]"
            )}
          >
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--muted-fg)]">Study Streak</p>
            <p className="text-2xl font-bold tracking-tight text-[var(--fg)]">
              {currentStreak} {currentStreak === 1 ? "day" : "days"}
            </p>
          </div>
        </div>
        <Link
          to="/settings"
          className="text-xs font-medium text-[var(--primary)] hover:underline"
        >
          Edit goal
        </Link>
      </div>

      {/* Mini Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            Best Streak
          </p>
          <p className="mt-1 text-base font-bold text-[var(--fg)]">
            {longestStreak} {longestStreak === 1 ? "day" : "days"}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <CalendarCheck className="h-3.5 w-3.5 text-[var(--primary)]" />
            Active (30d)
          </p>
          <p className="mt-1 text-base font-bold text-[var(--fg)]">{activeDaysLast30} days</p>
        </div>
      </div>

      {/* Weekly Goal Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--fg)]">
            <Target className="h-3.5 w-3.5 text-[var(--primary)]" />
            Weekly Learning Goal
          </span>
          <span className="font-semibold text-[var(--fg)]">
            {weeklyCompletedHours}h / {weeklyGoalHours}h
          </span>
        </div>

        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
          role="progressbar"
          aria-valuenow={weeklyProgressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Weekly learning goal progress"
        >
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              goalMet
                ? "bg-emerald-500"
                : "bg-gradient-to-r from-indigo-500 to-violet-500"
            )}
            style={{ width: `${Math.max(weeklyProgressPct, weeklyCompletedHours > 0 ? 4 : 0)}%` }}
          />
        </div>

        <p className="text-[11px] text-[var(--muted-fg)]">
          {goalMet
            ? "Goal reached this week! Keep your momentum going."
            : remainingHours === weeklyGoalHours
              ? "Complete a learning session this week to start filling your goal."
              : `${remainingHours}h more to hit your weekly target.`}
        </p>
      </div>
    </Card>
  );
}
