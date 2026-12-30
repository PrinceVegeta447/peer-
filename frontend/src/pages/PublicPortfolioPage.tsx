import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  GraduationCap,
  MapPin,
  Share2,
  Sparkles,
  Star,
} from "lucide-react";
import { toast } from "sonner";

import { ShareCardModal } from "@/components/profiles/ShareCardModal";
import { VerifiedCertificateModal } from "@/components/profiles/VerifiedCertificateModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";

export function PublicPortfolioPage() {
  const { userId } = useParams<{ userId: string }>();
  const [cardOpen, setCardOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const query = useQuery({
    queryKey: ["public-portfolio", userId],
    queryFn: () => api.getPublicPortfolio(userId!),
    enabled: Boolean(userId),
    retry: false,
  });

  const endorsementsQuery = useQuery({
    queryKey: ["user-endorsements", userId],
    queryFn: () => api.getUserEndorsements(userId!),
    enabled: Boolean(userId),
    retry: false,
  });

  const certQuery = useQuery({
    queryKey: ["teaching-certificate", userId],
    queryFn: () => api.getTeachingCertificate(userId!),
    enabled: Boolean(userId),
    retry: false,
  });

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    toast.success("Portfolio link copied!");
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-10">
        <Skeleton className="h-48 w-full rounded-3xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="space-y-4 p-8">
          <GraduationCap className="mx-auto h-10 w-10 text-[var(--muted-fg)]" />
          <h1 className="text-xl font-bold text-[var(--fg)]">Portfolio not found</h1>
          <p className="text-sm text-[var(--muted-fg)]">
            This PeerLoop student portfolio link may be invalid or no longer active.
          </p>
          <Link to="/" className="inline-block">
            <Button>Go to PeerLoop</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const p = query.data;
  const memberYear = new Date(p.member_since).getFullYear();

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:py-14">
      {/* Hero Banner */}
      <Card className="relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-2xl font-bold text-white shadow-md">
              {p.avatar_url ? (
                <img src={p.avatar_url} alt={p.full_name} className="h-full w-full object-cover" />
              ) : (
                getInitials(p.full_name)
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
                  {p.full_name}
                </h1>
                <Badge variant="success">Verified Learner</Badge>
                {certQuery.data?.reliability_pct !== null &&
                  certQuery.data?.reliability_pct !== undefined && (
                    <Badge variant="secondary">
                      {certQuery.data.reliability_pct}% Reliable
                    </Badge>
                  )}
              </div>
              {p.college && (
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[var(--muted-fg)]">
                  <GraduationCap className="h-4 w-4" />
                  {[p.college, p.course_branch, p.academic_year].filter(Boolean).join(" • ")}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-[var(--muted-fg)]">
                {p.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {p.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Member since {memberYear}
                </span>
                <span className="capitalize">{p.learning_mode} · {p.preferred_language}</span>
              </div>
              {p.bio && (
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--fg)]/85">{p.bio}</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyLink}>
              {copied ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy Link"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCertOpen(true)}>
              <Award className="h-4 w-4" />
              Certificate
            </Button>
            <Button size="sm" onClick={() => setCardOpen(true)}>
              <Share2 className="h-4 w-4" />
              Share Card
            </Button>
          </div>
        </div>
      </Card>

      {/* Verified KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="p-4">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <Award className="h-3.5 w-3.5 text-[var(--primary)]" />
            Total XP
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--primary)]">{p.total_xp}</p>
        </Card>
        <Card className="p-4">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <Calendar className="h-3.5 w-3.5 text-[var(--primary)]" />
            Sessions
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--fg)]">{p.sessions_completed}</p>
        </Card>
        <Card className="p-4">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <Clock className="h-3.5 w-3.5 text-[var(--primary)]" />
            Hours
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--fg)]">{p.total_learning_hours}h</p>
        </Card>
        <Card className="p-4">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            Rating
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--fg)]">
            {p.review_count > 0 ? p.avg_rating.toFixed(1) : "—"}
          </p>
        </Card>
        <Card className="col-span-2 p-4 sm:col-span-1">
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-fg)]">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            Streak
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--fg)]">
            {p.current_streak_days}d{" "}
            <span className="text-xs font-normal text-[var(--muted-fg)]">
              (best {p.longest_streak_days}d)
            </span>
          </p>
        </Card>
      </div>

      {/* Skills Exchange Matrix */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-3 p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--fg)]">
            <BookOpen className="h-4 w-4 text-[var(--primary)]" />
            Skills I Can Teach
          </h2>
          {p.teach_skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {p.teach_skills.map((s) => (
                <Badge key={s.skill_id}>
                  {s.name} · {s.proficiency_level}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted-fg)]">No teaching skills listed yet.</p>
          )}
        </Card>

        <Card className="space-y-3 p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--fg)]">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" />
            Skills I Want to Learn
          </h2>
          {p.learn_skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {p.learn_skills.map((s) => (
                <Badge key={s.skill_id} variant="outline">
                  {s.name}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted-fg)]">No learning skills listed yet.</p>
          )}
        </Card>
      </div>

      {/* Verified Peer Skill Endorsements */}
      {(endorsementsQuery.data?.length ?? 0) > 0 && (
        <Card className="space-y-3 p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--fg)]">
            <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
            Verified Peer Skill Endorsements
          </h2>
          <div className="flex flex-wrap gap-2">
            {endorsementsQuery.data!.map((e) => (
              <Badge key={e.skill_id} variant="success">
                {e.skill_name} · Endorsed by {e.endorsement_count}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* Unlocked Badges */}
      <Card className="space-y-4 p-6">
        <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--fg)]">
          <Award className="h-4 w-4 text-[var(--primary)]" />
          Unlocked Achievements ({p.achievements.length})
        </h2>
        {p.achievements.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {p.achievements.map((ach) => (
              <div
                key={ach.code}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4"
              >
                <p className="text-sm font-semibold text-[var(--fg)]">{ach.name}</p>
                <p className="mt-1 text-xs text-[var(--muted-fg)]">{ach.description}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--muted-fg)]">No badges unlocked yet.</p>
        )}
      </Card>

      {/* Public Reviews */}
      {p.recent_reviews.length > 0 && (
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--fg)]">
              Recent Peer Reviews ({p.review_count})
            </h2>
            <Badge variant="warning">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {p.avg_rating.toFixed(1)} / 5
            </Badge>
          </div>
          <ul className="space-y-3">
            {p.recent_reviews.map((rev, idx) => (
              <li key={idx} className="rounded-xl border border-[var(--border)] p-4">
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
        </Card>
      )}

      {/* CTA Footer */}
      <Card className="flex flex-col items-center justify-between gap-4 bg-gradient-to-r from-indigo-600/10 to-violet-600/10 p-6 text-center sm:flex-row sm:text-left">
        <div>
          <p className="text-sm font-semibold text-[var(--fg)]">
            Want to learn with {p.full_name.split(" ")[0]} on PeerLoop?
          </p>
          <p className="text-xs text-[var(--muted-fg)]">
            Exchange skills, run live sessions, and build your own verified portfolio.
          </p>
        </div>
        <Link to="/register">
          <Button size="sm">Join PeerLoop Free</Button>
        </Link>
      </Card>

      <ShareCardModal open={cardOpen} portfolio={p} onClose={() => setCardOpen(false)} />
      <VerifiedCertificateModal
        open={certOpen}
        certificate={certQuery.data ?? null}
        onClose={() => setCertOpen(false)}
      />
    </div>
  );
}
