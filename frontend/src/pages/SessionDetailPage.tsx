import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["session-detail", sessionId],
    queryFn: () => api.getSession(sessionId!),
    enabled: Boolean(sessionId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["session-detail", sessionId] });
    queryClient.invalidateQueries({ queryKey: ["sessions"] });
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
  };

  const handleJoin = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await api.requestJoinSession(sessionId);
      toast.success("Join request sent to the host!");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send join request.");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestAction = async (requestId: string, action: "accept" | "reject") => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await api.respondSessionRequest(sessionId, requestId, action);
      toast.success(action === "accept" ? "Participant accepted!" : "Request declined.");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async () => {
    if (!sessionId || !window.confirm("Mark this session as completed? Participants will earn XP.")) {
      return;
    }
    setBusy(true);
    try {
      await api.completeSession(sessionId);
      toast.success("Session completed! XP awarded to all participants.");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete session.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!sessionId || !window.confirm("Cancel this learning session?")) return;
    setBusy(true);
    try {
      await api.cancelSession(sessionId);
      toast.success("Session cancelled.");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel session.");
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Card className="py-16 text-center">
        <p className="text-sm text-[var(--destructive)]">Could not load session details.</p>
        <Link to="/sessions" className="mt-4 inline-block">
          <Button variant="outline" size="sm">
            Back to Sessions
          </Button>
        </Link>
      </Card>
    );
  }

  const s = query.data;
  const dt = new Date(s.scheduled_at);

  return (
    <div className="space-y-6">
      <Link
        to="/sessions"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted-fg)] hover:text-[var(--fg)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Sessions
      </Link>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{s.topic}</Badge>
              <Badge variant={s.status === "completed" ? "success" : "secondary"} className="capitalize">
                {s.status}
              </Badge>
              <Badge variant="outline" className="capitalize">
                {s.learning_mode}
              </Badge>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[var(--fg)] sm:text-3xl">{s.title}</h1>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-[var(--muted-fg)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {dt.toLocaleDateString()} at{" "}
                {dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {s.duration_minutes} minutes
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {s.participant_count}/{s.max_participants} participants
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {s.is_host && s.status !== "completed" && s.status !== "cancelled" && (
              <>
                <Button size="sm" isLoading={busy} onClick={handleComplete}>
                  <CheckCircle2 className="h-4 w-4" />
                  Mark Completed
                </Button>
                <Button variant="outline" size="sm" isLoading={busy} onClick={handleCancel}>
                  <XCircle className="h-4 w-4" />
                  Cancel
                </Button>
              </>
            )}

            {!s.is_participant && s.status === "scheduled" && (
              <Button
                size="sm"
                disabled={s.my_request_status === "pending"}
                isLoading={busy}
                onClick={handleJoin}
              >
                {s.my_request_status === "pending" ? "Request Pending" : "Request to Join"}
              </Button>
            )}
          </div>
        </div>

        {s.description && (
          <p className="mt-5 text-sm leading-relaxed text-[var(--fg)]/85">{s.description}</p>
        )}

        {/* Private Meeting Link */}
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
          <p className="text-xs font-semibold text-[var(--fg)]">Meeting Access</p>
          {s.is_participant ? (
            s.meeting_link ? (
              <a
                href={s.meeting_link}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--primary)] hover:underline"
              >
                {s.meeting_link}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <p className="mt-1 text-xs text-[var(--muted-fg)]">
                No meeting link added yet.
              </p>
            )
          ) : (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--muted-fg)]">
              <Lock className="h-3.5 w-3.5" />
              Private meeting link is visible only to confirmed participants.
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-4 p-6">
          <h2 className="text-base font-semibold text-[var(--fg)]">Participants</h2>
          <ul className="space-y-3">
            {s.participants.map((p) => (
              <li key={p.user_id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--primary)]">
                    {getInitials(p.full_name)}
                  </div>
                  <div>
                    <Link
                      to={`/students/${p.user_id}`}
                      className="text-sm font-medium text-[var(--fg)] hover:text-[var(--primary)]"
                    >
                      {p.full_name}
                    </Link>
                    <p className="text-xs text-[var(--muted-fg)]">{p.college || "PeerLoop Student"}</p>
                  </div>
                </div>
                <Badge variant={p.role === "host" ? "default" : "secondary"} className="capitalize">
                  {p.role}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        {s.is_host && (
          <Card className="space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--fg)]">
              Join Requests ({s.requests.length})
            </h2>
            {s.requests.length === 0 ? (
              <p className="text-xs text-[var(--muted-fg)]">No pending join requests.</p>
            ) : (
              <ul className="space-y-3">
                {s.requests.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--fg)]">{r.requester.full_name}</p>
                      {r.message && <p className="text-xs text-[var(--muted-fg)]">{r.message}</p>}
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        isLoading={busy}
                        onClick={() => handleRequestAction(r.id, "accept")}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={busy}
                        onClick={() => handleRequestAction(r.id, "reject")}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
