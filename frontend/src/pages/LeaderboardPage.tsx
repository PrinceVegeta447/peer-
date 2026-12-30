import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Award, Star, Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export function LeaderboardPage() {
  const currentUserId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");
  const query = useQuery({
    queryKey: ["leaderboard"],
    queryFn: () => api.getLeaderboard(50),
  });

  const rows = query.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <Badge className="mb-2">
          <Trophy className="h-3.5 w-3.5" />
          Community Rankings
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
          XP Leaderboard
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">
          Rankings earned strictly through server-validated sessions, hosting, positive reviews,
          and complete profiles.
        </p>
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : query.isError ? (
        <QueryErrorState
          title="Could not load leaderboard"
          message={
            query.error instanceof Error
              ? query.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : rows.length === 0 ? (
        <Card className="py-16 text-center text-sm text-[var(--muted-fg)]">
          No students ranked yet. Complete a profile or learning session to earn XP!
        </Card>
      ) : (
        <>
          {/* Top 3 podium cards */}
          <div className="grid gap-4 md:grid-cols-3">
            {rows.slice(0, 3).map((entry) => (
              <Card
                key={entry.user_id}
                className={cn(
                  "flex flex-col items-center p-6 text-center",
                  entry.rank === 1 && "border-amber-400/50 bg-amber-500/5"
                )}
              >
                <Badge
                  variant={entry.rank === 1 ? "warning" : "secondary"}
                  className="mb-3"
                >
                  #{entry.rank}
                </Badge>
                <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-base font-bold text-[var(--primary)]">
                  {entry.avatar_url ? (
                    <img
                      src={entry.avatar_url}
                      alt={entry.full_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(entry.full_name)
                  )}
                </div>
                <Link
                  to={`/students/${entry.user_id}`}
                  className="mt-3 text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                >
                  {entry.full_name}
                </Link>
                <p className="text-xs text-[var(--muted-fg)]">{entry.college || "PeerLoop Student"}</p>
                <p className="mt-3 inline-flex items-center gap-1 text-lg font-bold text-[var(--primary)]">
                  <Award className="h-4 w-4" />
                  {entry.total_xp} XP
                </p>
              </Card>
            ))}
          </div>

          {/* Full table */}
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60 text-xs text-[var(--muted-fg)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Rank</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Sessions</th>
                  <th className="px-4 py-3 font-medium">Rating</th>
                  <th className="px-4 py-3 text-right font-medium">XP</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((entry) => {
                  const isMe = entry.user_id === currentUserId;
                  return (
                  <tr
                    key={entry.user_id}
                    className={cn(
                      "border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--surface-muted)]/30",
                      isMe && "bg-[var(--accent-soft)]/30"
                    )}
                  >
                    <td className="px-4 py-3 font-semibold text-[var(--muted-fg)]">
                      #{entry.rank}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/students/${entry.user_id}`}
                        className="flex items-center gap-2.5 font-medium text-[var(--fg)] hover:text-[var(--primary)]"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-[11px] font-bold text-[var(--primary)]">
                          {entry.avatar_url ? (
                            <img
                              src={entry.avatar_url}
                              alt={entry.full_name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getInitials(entry.full_name)
                          )}
                        </div>
                        <div>
                          <p className="inline-flex items-center gap-1.5">
                            {entry.full_name}
                            {isMe && <Badge className="text-[10px]">You</Badge>}
                          </p>
                          {entry.college && (
                            <p className="text-[11px] font-normal text-[var(--muted-fg)]">
                              {entry.college}
                            </p>
                          )}
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[var(--muted-fg)]">{entry.sessions_completed}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {entry.review_count > 0 ? entry.avg_rating.toFixed(1) : "New"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[var(--primary)]">
                      {entry.total_xp}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
