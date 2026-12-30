import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, BarChart3, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ActivityHeatmap } from "@/components/dashboard/ActivityHeatmap";
import { StreakGoalCard } from "@/components/dashboard/StreakGoalCard";
import { VerifiedCertificateModal } from "@/components/profiles/VerifiedCertificateModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export function StatisticsPage() {
  const myUserId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");
  const [certOpen, setCertOpen] = useState(false);

  const query = useQuery({
    queryKey: ["dashboard-analytics"],
    queryFn: api.getDashboardAnalytics,
  });

  const certQuery = useQuery({
    queryKey: ["teaching-certificate", myUserId],
    queryFn: () => api.getTeachingCertificate(myUserId),
    enabled: Boolean(myUserId),
  });

  const scorecardsQuery = useQuery({
    queryKey: ["my-scorecards"],
    queryFn: api.getMyScorecards,
    enabled: Boolean(myUserId),
  });

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-9 w-64" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-60 rounded-2xl lg:col-span-4" />
          <Skeleton className="h-60 rounded-2xl lg:col-span-8" />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <QueryErrorState
        title="Could not load learning statistics"
        message={
          query.error instanceof Error
            ? query.error.message
            : "Please verify your connection and try again."
        }
        onRetry={() => query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  }

  const d = query.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="secondary" className="mb-2">
            <BarChart3 className="h-3.5 w-3.5" />
            Progress Analytics
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            My Learning Statistics
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Live metrics computed from your completed sessions, XP ledger, and earned achievements.
          </p>
        </div>

        {certQuery.data && (
          <Button variant="outline" size="sm" onClick={() => setCertOpen(true)}>
            <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
            View Verified Certificate
          </Button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Total Learning Hours</p>
          <p className="mt-2 text-2xl font-bold text-[var(--fg)]">{d.total_learning_hours}h</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Sessions Completed</p>
          <p className="mt-2 text-2xl font-bold text-[var(--fg)]">{d.sessions_completed}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Average Rating</p>
          <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
            {d.review_count > 0 ? `${d.avg_rating.toFixed(1)} / 5` : "—"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Total XP</p>
          <p className="mt-2 text-2xl font-bold text-[var(--primary)]">{d.total_xp} XP</p>
        </Card>
      </div>

      {/* Study Streak, Weekly Goal & 12-Week Activity Heatmap */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <StreakGoalCard
            currentStreak={d.current_streak_days}
            longestStreak={d.longest_streak_days}
            activeDaysLast30={d.active_days_last_30}
            weeklyGoalHours={d.weekly_goal_hours}
            weeklyCompletedHours={d.weekly_goal_completed_hours}
            weeklyProgressPct={d.weekly_goal_progress_pct}
          />
        </div>
        <div className="lg:col-span-8">
          <ActivityHeatmap data={d.daily_activity} />
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 text-sm font-semibold text-[var(--fg)]">
            Weekly Learning Hours (Last 8 Weeks)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.weekly_activity}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="week_label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="hours"
                  stroke="#4f46e5"
                  fill="#6366f1"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="mb-4 text-sm font-semibold text-[var(--fg)]">XP Breakdown by Source</h2>
          {d.xp_breakdown.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-[var(--muted-fg)]">
              Earn XP by completing your profile, sessions, or receiving positive reviews.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.xp_breakdown}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis dataKey="reason" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="amount" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Achievements */}
      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[var(--primary)]" />
          <h2 className="text-base font-semibold text-[var(--fg)]">
            Achievements ({d.achievements.filter((a) => a.unlocked).length}/{d.achievements.length})
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.achievements.map((ach) => (
            <div
              key={ach.code}
              className={cn(
                "rounded-xl border p-4",
                ach.unlocked
                  ? "border-emerald-500/35 bg-emerald-500/5"
                  : "border-[var(--border)] bg-[var(--surface-muted)]/30 opacity-70"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[var(--fg)]">{ach.name}</p>
                {ach.unlocked ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                ) : (
                  <Lock className="h-4 w-4 text-[var(--muted-fg)]" />
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--muted-fg)]">{ach.description}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Mock Interview Scorecards */}
      {(scorecardsQuery.data?.length ?? 0) > 0 && (
        <Card className="space-y-3 p-6">
          <h2 className="text-base font-semibold text-[var(--fg)]">
            Mock Interview Scorecards ({scorecardsQuery.data!.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {scorecardsQuery.data!.slice(0, 6).map((sc) => (
              <div key={sc.id} className="rounded-xl border border-[var(--border)] p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--fg)]">{sc.problem_title}</span>
                  <Badge variant="success">{sc.overall_score.toFixed(1)} / 5</Badge>
                </div>
                <p className="text-[var(--muted-fg)]">
                  {sc.role_track} · {sc.interviewer_name} → {sc.candidate_name}
                </p>
                {sc.strengths && <p className="text-[var(--fg)]/85">+ {sc.strengths}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent XP Ledger */}
      <Card className="space-y-3 p-6">
        <h2 className="text-base font-semibold text-[var(--fg)]">Recent XP Activity</h2>
        {d.recent_xp.length === 0 ? (
          <p className="text-xs text-[var(--muted-fg)]">No XP transactions yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)] text-sm">
            {d.recent_xp.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-medium text-[var(--fg)]">{tx.description}</p>
                  <p className="text-[11px] text-[var(--muted-fg)]">
                    {new Date(tx.created_at).toLocaleString()}
                  </p>
                </div>
                <Badge variant="success">+{tx.amount} XP</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <VerifiedCertificateModal
        open={certOpen}
        certificate={certQuery.data ?? null}
        onClose={() => setCertOpen(false)}
      />
    </div>
  );
}
