import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { NotificationItem } from "@/types/messaging";

function linkForNotification(n: NotificationItem): string | null {
  if (n.entity_type === "session" && n.entity_id) return `/sessions/${n.entity_id}`;
  if (n.entity_type === "conversation") {
    return n.entity_id ? `/messages?c=${encodeURIComponent(n.entity_id)}` : `/messages`;
  }
  if (n.entity_type === "connection_request") return `/connections`;
  if (n.entity_type === "achievement") return `/statistics`;
  return null;
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.listNotifications(100),
  });

  const handleMarkRead = async (id: string) => {
    setMarkingId(id);
    try {
      await api.markNotificationRead(id);
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark notification read.");
    } finally {
      setMarkingId(null);
    }
  };

  const handleReadAll = async () => {
    setMarkingAll(true);
    try {
      await api.markAllNotificationsRead();
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("All notifications marked as read.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update notifications.");
    } finally {
      setMarkingAll(false);
    }
  };

  const allItems = query.data?.items ?? [];
  const items = filter === "unread" ? allItems.filter((n) => !n.is_read) : allItems;
  const unreadCount = query.data?.unread_count ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="secondary" className="mb-2">
            <Bell className="h-3.5 w-3.5" />
            Activity Feed
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Live updates for connection requests, messages, and sessions.
          </p>
        </div>

        {unreadCount > 0 && (
          <Button variant="outline" size="sm" isLoading={markingAll} onClick={handleReadAll}>
            <CheckCheck className="h-4 w-4" />
            Mark all as read ({unreadCount})
          </Button>
        )}
      </div>

      <div className="flex gap-2">
        {(["all", "unread"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer",
              filter === key
                ? "bg-[var(--primary)] text-white"
                : "bg-[var(--surface-muted)] text-[var(--muted-fg)] hover:text-[var(--fg)]"
            )}
          >
            {key}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : query.isError ? (
        <QueryErrorState
          title="Could not load notifications"
          message={
            query.error instanceof Error
              ? query.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : items.length === 0 ? (
        <Card className="py-16 text-center text-sm text-[var(--muted-fg)]">
          {filter === "unread" ? "No unread notifications." : "No notifications yet."}
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const href = linkForNotification(n);
            return (
              <Card
                key={n.id}
                className={cn(
                  "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
                  !n.is_read && "border-[var(--primary)]/35 bg-[var(--accent-soft)]/25"
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[var(--primary)]" />
                    )}
                    <p className="text-sm font-semibold text-[var(--fg)]">{n.title}</p>
                    <span className="text-[11px] text-[var(--muted-fg)]">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted-fg)]">{n.body}</p>
                </div>

                <div className="flex shrink-0 gap-2">
                  {href && (
                    <Link to={href}>
                      <Button variant="outline" size="sm">
                        Open
                      </Button>
                    </Link>
                  )}
                  {!n.is_read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={markingId === n.id}
                      onClick={() => handleMarkRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
