import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  Clock,
  MessageSquare,
  Settings,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ActivityHeatmap } from "@/components/dashboard/ActivityHeatmap";
import { StreakGoalCard } from "@/components/dashboard/StreakGoalCard";
import { ProfileCompletionBar } from "@/components/profiles/ProfileCompletionBar";
import { ShareCardModal } from "@/components/profiles/ShareCardModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export function DashboardPage() {
  const { profile, supabaseUser } = useAuthStore();
  const [shareOpen, setShareOpen] = useState(false);

  const analyticsQuery = useQuery({
    queryKey: ["dashboard-analytics"],
    queryFn: api.getDashboardAnalytics,
    retry: false,
  });

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: api.getMyProfile,
    retry: false,
  });

  const student = profileQuery.data;
  const analytics = analyticsQuery.data;
  const myUserId = student?.user_id || profile?.id || supabaseUser?.id || "";

  const portfolioQuery = useQuery({
    queryKey: ["public-portfolio", myUserId],
    queryFn: () => api.getPublicPortfolio(myUserId),
    enabled: Boolean(myUserId) && shareOpen,
  });
  const displayName =
    student?.full_name ||
    profile?.full_name ||
    (supabaseUser?.user_metadata?.full_name as string | undefined) ||
    supabaseUser?.email ||
    "Student";

  return (
    <div className="space-y-6">
      {/* Top Greeting & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge className="mb-2">Student Dashboard</Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Welcome back, {displayName}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Your real-time overview of matches, sessions, messages, and learning progress.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/matches">
            <Button size="sm">
              <Sparkles className="h-4 w-4" />
              Find Partners
            </Button>
          </Link>
          <Link to="/sessions">
            <Button variant="outline" size="sm">
              <Calendar className="h-4 w-4" />
              Sessions
            </Button>
          </Link>
          {myUserId && (
            <Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
              <Share2 className="h-4 w-4" />
              Share Card
            </Button>
          )}
          <Link to="/settings">
            <Button variant="ghost" size="sm">
              <Settings className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Real Stats Row */}
      {analyticsQuery.isError ? (
        <QueryErrorState
          title="Unable to load dashboard analytics"
          message={
            analyticsQuery.error instanceof Error
              ? analyticsQuery.error.message
              : "Could not reach the PeerLoop API. Please retry."
          }
          onRetry={() => analyticsQuery.refetch()}
          isRetrying={analyticsQuery.isFetching}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-fg)]">
              <Clock className="h-3.5 w-3.5 text-[var(--primary)]" />
              Learning Hours
            </p>
            {analyticsQuery.isLoading ? (
              <Skeleton className="mt-2.5 h-8 w-20" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
                {analytics ? `${analytics.total_learning_hours}h` : "0h"}
              </p>
            )}
          </Card>
          <Card className="p-5">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-fg)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--primary)]" />
              Sessions Completed
            </p>
            {analyticsQuery.isLoading ? (
              <Skeleton className="mt-2.5 h-8 w-16" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
                {analytics ? analytics.sessions_completed : 0}
              </p>
            )}
          </Card>
          <Card className="p-5">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-fg)]">
              <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
              Connections
            </p>
            {analyticsQuery.isLoading ? (
              <Skeleton className="mt-2.5 h-8 w-16" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
                {analytics ? analytics.connections_count : 0}
              </p>
            )}
          </Card>
          <Card className="p-5">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-fg)]">
              <Award className="h-3.5 w-3.5 text-[var(--primary)]" />
              XP Earned
            </p>
            {analyticsQuery.isLoading ? (
              <Skeleton className="mt-2.5 h-8 w-24" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-[var(--primary)]">
                {analytics ? `${analytics.total_xp} XP` : "0 XP"}
              </p>
            )}
          </Card>
        </div>
      )}

      {/* Profile completion callout */}
      {student && student.completion_percentage < 100 && (
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <ProfileCompletionBar percentage={student.completion_percentage} />
          </div>
          <Link to="/settings">
            <Button size="sm" variant="outline">
              Finish Profile
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </Card>
      )}

      {/* Study Streak, Weekly Goal & 12-Week Activity Heatmap */}
      {analyticsQuery.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-60 rounded-2xl lg:col-span-4" />
          <Skeleton className="h-60 rounded-2xl lg:col-span-8" />
        </div>
      ) : (
        analytics && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <StreakGoalCard
                currentStreak={analytics.current_streak_days}
                longestStreak={analytics.longest_streak_days}
                activeDaysLast30={analytics.active_days_last_30}
                weeklyGoalHours={analytics.weekly_goal_hours}
                weeklyCompletedHours={analytics.weekly_goal_completed_hours}
                weeklyProgressPct={analytics.weekly_goal_progress_pct}
              />
            </div>
            <div className="lg:col-span-8">
              <ActivityHeatmap data={analytics.daily_activity} />
            </div>
          </div>
        )
      )}

      {/* Activity Chart & Recommended Partners */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--fg)]">Learning Activity (8 Weeks)</h2>
            <Link to="/statistics" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Full stats
            </Link>
          </div>
          {analyticsQuery.isLoading ? (
            <Skeleton className="h-56 w-full rounded-xl" />
          ) : analytics ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.weekly_activity}>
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
          ) : (
            <p className="py-12 text-center text-xs text-[var(--muted-fg)]">
              Connect PostgreSQL to visualize your real learning activity.
            </p>
          )}
        </Card>

        <Card className="space-y-4 p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--fg)]">Recommended Partners</h2>
            <Link to="/matches" className="text-xs font-medium text-[var(--primary)] hover:underline">
              See all
            </Link>
          </div>
          {analyticsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 rounded-xl" />
              <Skeleton className="h-14 rounded-xl" />
            </div>
          ) : analytics && analytics.recommended_partners.length > 0 ? (
            <ul className="space-y-2.5">
              {analytics.recommended_partners.map((m) => (
                <li
                  key={m.user_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--primary)]">
                      {getInitials(m.full_name)}
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/students/${m.user_id}`}
                        className="block truncate text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                      >
                        {m.full_name}
                      </Link>
                      <p className="truncate text-[11px] text-[var(--muted-fg)]">
                        {m.match_reasons[0] || m.college || "Compatible peer"}
                      </p>
                    </div>
                  </div>
                  <Badge variant="success" className="shrink-0">
                    {m.compatibility_score}%
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--muted-fg)]">
              Add teaching & learning skills to receive tailored partner recommendations.
            </p>
          )}
        </Card>
      </div>

      {/* Upcoming Sessions, Recent Messages & Skills */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
              <Calendar className="h-4 w-4 text-[var(--primary)]" />
              Upcoming Sessions
            </h2>
            <Link to="/sessions" className="text-xs font-medium text-[var(--primary)] hover:underline">
              View all
            </Link>
          </div>
          {analyticsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : analytics && analytics.upcoming_sessions.length > 0 ? (
            <ul className="space-y-2 text-xs">
              {analytics.upcoming_sessions.map((s) => (
                <li key={s.id} className="rounded-lg border border-[var(--border)] p-2.5">
                  <Link
                    to={`/sessions/${s.id}`}
                    className="font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                  >
                    {s.title}
                  </Link>
                  <p className="mt-0.5 text-[var(--muted-fg)]">
                    {new Date(s.scheduled_at).toLocaleString()} · {s.duration_minutes}m
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-xs text-[var(--muted-fg)]">No upcoming sessions scheduled.</p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
              <MessageSquare className="h-4 w-4 text-[var(--primary)]" />
              Recent Messages
            </h2>
            <Link to="/messages" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Inbox
            </Link>
          </div>
          {analyticsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : analytics && analytics.recent_messages.length > 0 ? (
            <ul className="space-y-2 text-xs">
              {analytics.recent_messages.map((c) => (
                <li key={c.id} className="rounded-lg border border-[var(--border)] p-2.5">
                  <Link
                    to={`/messages?c=${c.id}`}
                    className="flex items-center justify-between font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                  >
                    <span>{c.peer.full_name}</span>
                    {c.unread_count > 0 && <Badge>{c.unread_count}</Badge>}
                  </Link>
                  <p className="mt-0.5 truncate text-[var(--muted-fg)]">
                    {c.last_message_preview || "Open conversation"}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-xs text-[var(--muted-fg)]">No recent messages yet.</p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
              <Bell className="h-4 w-4 text-[var(--primary)]" />
              Recent Notifications
            </h2>
            <Link to="/notifications" className="text-xs font-medium text-[var(--primary)] hover:underline">
              All
            </Link>
          </div>
          {analyticsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : analytics && analytics.recent_notifications.length > 0 ? (
            <ul className="space-y-2 text-xs">
              {analytics.recent_notifications.slice(0, 4).map((n) => (
                <li key={n.id} className="rounded-lg border border-[var(--border)] p-2.5">
                  <p className="font-semibold text-[var(--fg)]">{n.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-[var(--muted-fg)]">{n.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-xs text-[var(--muted-fg)]">No notifications yet.</p>
          )}
        </Card>
      </div>

      {/* Skills Teaching & Learning */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
              <BookOpen className="h-4 w-4 text-[var(--primary)]" />
              Skills You’re Teaching
            </h2>
            <Link to="/settings" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Manage
            </Link>
          </div>
          {student && student.teach_skills.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {student.teach_skills.map((skill) => (
                <Badge key={skill.skill_id}>
                  {skill.name} · {skill.proficiency_level}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted-fg)]">No teaching skills added yet.</p>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              Skills You’re Learning
            </h2>
            <Link to="/settings" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Manage
            </Link>
          </div>
          {student && student.learn_skills.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {student.learn_skills.map((skill) => (
                <Badge key={skill.skill_id} variant="outline">
                  {skill.name}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted-fg)]">No learning goals selected yet.</p>
          )}
        </Card>
      </div>

      <ShareCardModal
        open={shareOpen}
        portfolio={portfolioQuery.data ?? null}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
