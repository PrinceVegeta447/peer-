import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Share2,
  Star,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { DAYS_OF_WEEK } from "@/types/profile";

export function StudentProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const matchQuery = useQuery({
    queryKey: ["match-detail", userId],
    queryFn: () => api.getMatchDetail(userId!),
    enabled: Boolean(userId),
  });

  const reviewsQuery = useQuery({
    queryKey: ["user-reviews", userId],
    queryFn: () => api.getUserReviews(userId!),
    enabled: Boolean(userId),
  });

  const endorsementsQuery = useQuery({
    queryKey: ["user-endorsements", userId],
    queryFn: () => api.getUserEndorsements(userId!),
    enabled: Boolean(userId),
  });

  const certQuery = useQuery({
    queryKey: ["teaching-certificate", userId],
    queryFn: () => api.getTeachingCertificate(userId!),
    enabled: Boolean(userId),
  });

  const handleConnect = async () => {
    if (!userId) return;
    setBusy(true);
    try {
      await api.sendConnectionRequest(userId);
      toast.success("Connection request sent.");
      queryClient.invalidateQueries({ queryKey: ["match-detail", userId] });
      queryClient.invalidateQueries({ queryKey: ["connection-requests"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (requestId: string) => {
    setBusy(true);
    try {
      await api.actOnConnectionRequest(requestId, "accept");
      toast.success("Connection accepted!");
      queryClient.invalidateQueries({ queryKey: ["match-detail", userId] });
      queryClient.invalidateQueries({ queryKey: ["connections"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not accept request.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (connectionId: string) => {
    if (!window.confirm("Remove this connection?")) return;
    setBusy(true);
    try {
      await api.removeConnection(connectionId);
      toast.success("Connection removed.");
      queryClient.invalidateQueries({ queryKey: ["match-detail", userId] });
      queryClient.invalidateQueries({ queryKey: ["connections"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove connection.");
    } finally {
      setBusy(false);
    }
  };

  if (matchQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (matchQuery.isError || !matchQuery.data) {
    return (
      <Card className="py-16 text-center">
        <p className="text-sm text-[var(--destructive)]">Could not load student profile.</p>
        <Link to="/explore" className="mt-4 inline-block">
          <Button variant="outline" size="sm">
            Back to Explore
          </Button>
        </Link>
      </Card>
    );
  }

  const s = matchQuery.data;

  return (
    <div className="space-y-6">
      <Link
        to="/explore"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted-fg)] hover:text-[var(--fg)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Explore
      </Link>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-xl font-bold text-[var(--primary)]">
              {s.avatar_url ? (
                <img src={s.avatar_url} alt={s.full_name} className="h-full w-full object-cover" />
              ) : (
                getInitials(s.full_name)
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-[var(--fg)]">{s.full_name}</h1>
                <Badge variant={s.compatibility_score >= 75 ? "success" : "default"}>
                  {s.compatibility_score}% Match
                </Badge>
                {certQuery.data?.reliability_pct !== null &&
                  certQuery.data?.reliability_pct !== undefined && (
                    <Badge variant="secondary">
                      {certQuery.data.reliability_pct}% Reliable
                    </Badge>
                  )}
              </div>
              {s.college && (
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[var(--muted-fg)]">
                  <GraduationCap className="h-4 w-4" />
                  {[s.college, s.course_branch, s.academic_year].filter(Boolean).join(" • ")}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-[var(--muted-fg)]">
                {s.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {s.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[var(--fg)] font-medium">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {s.review_count > 0 ? `${s.avg_rating.toFixed(1)} (${s.review_count})` : "No reviews yet"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Award className="h-3.5 w-3.5 text-[var(--primary)]" />
                  {s.total_xp} XP
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link to={`/u/${s.user_id}`}>
              <Button variant="outline">
                <Share2 className="h-4 w-4" />
                Portfolio
              </Button>
            </Link>
            {s.connection_status === "connected" && s.connection_id ? (
              <>
                <Button variant="secondary" disabled>
                  <Check className="h-4 w-4 text-[var(--success)]" />
                  Connected
                </Button>
                <Button
                  variant="outline"
                  isLoading={busy}
                  onClick={() => handleRemove(s.connection_id!)}
                >
                  <UserMinus className="h-4 w-4" />
                  Remove
                </Button>
              </>
            ) : s.connection_status === "pending_sent" ? (
              <Button variant="secondary" disabled>
                <Clock className="h-4 w-4" />
                Request Pending
              </Button>
            ) : s.connection_status === "pending_received" && s.connection_request_id ? (
              <Button isLoading={busy} onClick={() => handleAccept(s.connection_request_id!)}>
                Accept Request
              </Button>
            ) : (
              <Button isLoading={busy} onClick={handleConnect}>
                <UserPlus className="h-4 w-4" />
                Connect
              </Button>
            )}
          </div>
        </div>

        {s.bio && <p className="mt-6 text-sm leading-relaxed text-[var(--fg)]/85">{s.bio}</p>}
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Compatibility breakdown */}
        <Card className="space-y-4 p-6">
          <h2 className="text-base font-semibold text-[var(--fg)]">Compatibility Breakdown</h2>
          <div className="space-y-2.5 text-xs">
            {[
              { label: "Skill Compatibility", val: s.score_breakdown.skills_score, max: 45 },
              { label: "Availability Overlap", val: s.score_breakdown.availability_score, max: 20 },
              { label: "Language Match", val: s.score_breakdown.language_score, max: 15 },
              { label: "Learning Preferences", val: s.score_breakdown.preference_score, max: 10 },
              { label: "Profile Completeness", val: s.score_breakdown.completeness_score, max: 10 },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--muted-fg)]">{row.label}</span>
                  <span className="font-semibold text-[var(--fg)]">
                    {row.val} / {row.max}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-600"
                    style={{ width: `${Math.min(100, (row.val / row.max) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {s.match_reasons.length > 0 && (
            <ul className="space-y-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-fg)]">
              {s.match_reasons.map((r) => (
                <li key={r} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Skills & Availability */}
        <Card className="space-y-5 p-6">
          <div>
            <h2 className="mb-2 text-sm font-semibold text-[var(--fg)]">Can Teach</h2>
            <div className="flex flex-wrap gap-1.5">
              {s.teach_skills.length > 0 ? (
                s.teach_skills.map((sk) => (
                  <Badge key={sk.skill_id}>
                    {sk.name} · {sk.proficiency_level}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-[var(--muted-fg)]">None listed</span>
              )}
            </div>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-[var(--fg)]">Wants to Learn</h2>
            <div className="flex flex-wrap gap-1.5">
              {s.learn_skills.length > 0 ? (
                s.learn_skills.map((sk) => (
                  <Badge key={sk.skill_id} variant="outline">
                    {sk.name}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-[var(--muted-fg)]">None listed</span>
              )}
            </div>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-[var(--fg)]">Availability</h2>
            {s.availability.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {s.availability.map((slot, idx) => {
                  const day = DAYS_OF_WEEK.find((d) => d.value === slot.day_of_week)?.label ?? "";
                  return (
                    <Badge key={`${slot.day_of_week}-${slot.time_slot}-${idx}`} variant="secondary">
                      {day} · {slot.time_slot}
                    </Badge>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs text-[var(--muted-fg)]">Not specified</span>
            )}
          </div>

          {(endorsementsQuery.data?.length ?? 0) > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold text-[var(--fg)]">
                Verified Peer Endorsements
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {endorsementsQuery.data!.map((e) => (
                  <Badge key={e.skill_id} variant="success">
                    <CheckCircle2 className="h-3 w-3" />
                    {e.skill_name} · {e.endorsement_count}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Reviews & Ratings */}
      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--fg)]">
            Reviews & Ratings ({reviewsQuery.data?.review_count ?? s.review_count})
          </h2>
          {(reviewsQuery.data?.review_count ?? 0) > 0 && (
            <Badge variant="warning">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {reviewsQuery.data!.avg_rating.toFixed(1)} / 5
            </Badge>
          )}
        </div>
        {!reviewsQuery.data || reviewsQuery.data.items.length === 0 ? (
          <p className="text-xs text-[var(--muted-fg)]">No peer reviews submitted yet.</p>
        ) : (
          <ul className="space-y-3">
            {reviewsQuery.data.items.map((rev) => (
              <li key={rev.id} className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--fg)]">{rev.reviewer_name}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {rev.rating}/5
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-1.5 text-sm text-[var(--fg)]/85">{rev.comment}</p>
                )}
                <p className="mt-1.5 text-[11px] text-[var(--muted-fg)]">
                  {new Date(rev.created_at).toLocaleDateString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
