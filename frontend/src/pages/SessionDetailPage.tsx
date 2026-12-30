import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  Pencil,
  UserPlus,
  Users,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { EditSessionModal } from "@/components/sessions/EditSessionModal";
import { InviteMembersModal } from "@/components/sessions/InviteMembersModal";
import { SessionResourcesPanel } from "@/components/sessions/SessionResourcesPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { downloadSessionIcs } from "@/utils/calendar";

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");
  const [busy, setBusy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [revieweeId, setRevieweeId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [endorseSkillId, setEndorseSkillId] = useState("");
  const [endorsing, setEndorsing] = useState(false);

  const query = useQuery({
    queryKey: ["session-detail", sessionId],
    queryFn: () => api.getSession(sessionId!),
    enabled: Boolean(sessionId),
  });

  const skillsQuery = useQuery({
    queryKey: ["skills-catalog"],
    queryFn: () => api.listSkills(),
    enabled: Boolean(query.data?.is_participant && query.data?.status === "completed"),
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
            {s.is_participant && s.status !== "cancelled" && (
              <Link to={`/sessions/${s.id}/room`}>
                <Button size="sm">
                  <Video className="h-4 w-4" />
                  Join Session Room
                </Button>
              </Link>
            )}

            {s.is_host && s.status !== "completed" && s.status !== "cancelled" && (
              <>
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-4 w-4" />
                  Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => setInviteOpen(true)}>
                  <UserPlus className="h-4 w-4" />
                  Invite Members
                </Button>
                <Button variant="secondary" size="sm" isLoading={busy} onClick={handleComplete}>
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

        {/* In-App Room & External Link */}
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
          <p className="text-xs font-semibold text-[var(--fg)]">Session Room Access</p>
          {s.is_participant ? (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {s.status !== "cancelled" ? (
                <Link to={`/sessions/${s.id}/room`}>
                  <Button size="sm">
                    <Video className="h-4 w-4" />
                    Enter In-App Video Room
                  </Button>
                </Link>
              ) : (
                <span className="text-xs text-[var(--muted-fg)]">Room closed (session cancelled).</span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const link = `${window.location.origin}/sessions/${s.id}/room`;
                  await navigator.clipboard.writeText(link);
                  toast.success("Session room link copied!");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  downloadSessionIcs(s);
                  toast.success("Calendar invite (.ics) downloaded!");
                }}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Add to Calendar
              </Button>
              {s.meeting_link && (
                <a
                  href={s.meeting_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
                >
                  Open optional external link
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          ) : (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--muted-fg)]">
              <Lock className="h-3.5 w-3.5" />
              The in-app video room and meeting link are visible only to confirmed participants.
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

      {/* Shared Study Resources Vault (participants only) */}
      {s.is_participant ? (
        <SessionResourcesPanel
          sessionId={s.id}
          currentUserId={currentUserId}
          isHost={s.is_host}
          participants={s.participants}
        />
      ) : (
        <Card className="flex items-center gap-2 p-5 text-xs text-[var(--muted-fg)]">
          <Lock className="h-4 w-4 shrink-0" />
          Shared study resources and cheat sheets are accessible only to confirmed participants.
        </Card>
      )}

      {/* Post-session Peer Review */}
      {s.is_participant && s.status === "completed" && s.participants.filter((p) => p.user_id !== currentUserId).length > 0 && (
        <Card className="space-y-4 p-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--fg)]">Leave a Partner Review</h2>
            <p className="text-xs text-[var(--muted-fg)]">
              Ratings of 4–5 stars award your learning partner +20 XP (server-verified once per
              session).
            </p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const target =
                revieweeId || s.participants.find((p) => p.user_id !== currentUserId)?.user_id;
              if (!target || !sessionId) return;
              setSubmittingReview(true);
              try {
                await api.submitReview({
                  session_id: sessionId,
                  reviewee_id: target,
                  rating,
                  comment: comment.trim() || undefined,
                });
                toast.success("Review submitted! Thank you for the feedback.");
                setComment("");
                queryClient.invalidateQueries({ queryKey: ["user-reviews", target] });
                queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not submit review.");
              } finally {
                setSubmittingReview(false);
              }
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--fg)]">Partner</label>
              <select
                value={
                  revieweeId || s.participants.find((p) => p.user_id !== currentUserId)?.user_id || ""
                }
                onChange={(e) => setRevieweeId(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                {s.participants
                  .filter((p) => p.user_id !== currentUserId)
                  .map((p) => (
                    <option key={p.user_id} value={p.user_id}>
                      {p.full_name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--fg)]">Rating (1–5)</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} star{n > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-[var(--fg)]">Feedback (optional)</label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what went well during this learning session..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--fg)]"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" isLoading={submittingReview}>
                Submit Review
              </Button>
            </div>
          </form>

          {/* Verified Peer Skill Endorsement */}
          {(skillsQuery.data?.length ?? 0) > 0 && (
            <div className="border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold text-[var(--fg)]">
                Endorse a Skill Your Partner Demonstrated
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--muted-fg)]">
                Adds a verified peer-endorsement badge to their profile and public portfolio.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  value={endorseSkillId || skillsQuery.data![0]?.id || ""}
                  onChange={(e) => setEndorseSkillId(e.target.value)}
                  aria-label="Skill to endorse"
                  className="h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--fg)]"
                >
                  {skillsQuery.data!.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.name} ({sk.category})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={endorsing}
                  onClick={async () => {
                    const target =
                      revieweeId ||
                      s.participants.find((p) => p.user_id !== currentUserId)?.user_id;
                    const skId = endorseSkillId || skillsQuery.data![0]?.id;
                    if (!target || !skId || !sessionId) return;
                    setEndorsing(true);
                    try {
                      const res = await api.endorseSkill({
                        endorsed_user_id: target,
                        skill_id: skId,
                        session_id: sessionId,
                      });
                      toast.success(`Endorsed ${res.skill_name}!`);
                      queryClient.invalidateQueries({ queryKey: ["user-endorsements", target] });
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Could not endorse skill.");
                    } finally {
                      setEndorsing(false);
                    }
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                  Endorse Skill
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <InviteMembersModal
        open={inviteOpen}
        sessionId={s.id}
        sessionTitle={s.title}
        existingParticipantIds={s.participants.map((p) => p.user_id)}
        onClose={() => setInviteOpen(false)}
        onInvited={refresh}
      />

      <EditSessionModal
        open={editOpen}
        session={s}
        onClose={() => setEditOpen(false)}
        onUpdated={refresh}
      />
    </div>
  );
}
