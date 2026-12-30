import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Clock, Plus, Users } from "lucide-react";

import { CreateSessionModal } from "@/components/sessions/CreateSessionModal";
import { SessionCalendarView } from "@/components/sessions/SessionCalendarView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { SessionStatus } from "@/types/session";

type SessionTab = "upcoming" | "past" | "discover" | "calendar";

const statusVariant: Record<SessionStatus, "default" | "success" | "warning" | "secondary"> = {
  scheduled: "default",
  ongoing: "warning",
  completed: "success",
  cancelled: "secondary",
};

export function SessionsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SessionTab>("upcoming");
  const [createOpen, setCreateOpen] = useState(false);

  const scope = tab === "calendar" ? "mine" : tab;
  const query = useQuery({
    queryKey: ["sessions", scope],
    queryFn: () => api.listSessions(scope),
  });

  const sessions = query.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="secondary" className="mb-2">
            <Calendar className="h-3.5 w-3.5" />
            Collaborative Scheduling
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Learning Sessions
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Schedule 1:1 skill exchanges, manage join requests, and keep meeting links organized.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Schedule Session
        </Button>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-[var(--border)]">
        {[
          { key: "upcoming" as SessionTab, label: "Upcoming" },
          { key: "past" as SessionTab, label: "Past" },
          { key: "discover" as SessionTab, label: "Discover Open" },
          { key: "calendar" as SessionTab, label: "Calendar View" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer",
              tab === item.key
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted-fg)] hover:text-[var(--fg)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : query.isError ? (
        <QueryErrorState
          title="Could not load learning sessions"
          message={
            query.error instanceof Error
              ? query.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : tab === "calendar" ? (
        <SessionCalendarView sessions={sessions} />
      ) : sessions.length === 0 ? (
        <Card className="py-16 text-center">
          <Calendar className="mx-auto h-8 w-8 text-[var(--muted-fg)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--fg)]">No sessions here yet</h2>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            {tab === "discover"
              ? "There are no open sessions from other peers right now."
              : "Schedule a session with one of your connected learning partners."}
          </p>
          <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Schedule Session
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {sessions.map((s) => {
            const dt = new Date(s.scheduled_at);
            return (
              <Card
                key={s.id}
                className="flex h-full flex-col justify-between p-5 transition-colors hover:border-[var(--primary)]/40"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[var(--primary)]">{s.topic}</p>
                      <h3 className="mt-0.5 text-base font-semibold text-[var(--fg)]">{s.title}</h3>
                    </div>
                    <Badge variant={statusVariant[s.status]} className="capitalize shrink-0">
                      {s.status}
                    </Badge>
                  </div>

                  {s.description && (
                    <p className="line-clamp-2 text-xs text-[var(--muted-fg)]">{s.description}</p>
                  )}

                  <div className="flex flex-wrap gap-3 text-xs text-[var(--muted-fg)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {dt.toLocaleDateString()} ·{" "}
                      {dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {s.duration_minutes}m
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {s.participant_count}/{s.max_participants}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
                  <span className="text-xs text-[var(--muted-fg)]">Host: {s.host.full_name}</span>
                  <Link to={`/sessions/${s.id}`}>
                    <Button variant="outline" size="sm">
                      View Details
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <CreateSessionModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["sessions"] })}
      />
    </div>
  );
}
