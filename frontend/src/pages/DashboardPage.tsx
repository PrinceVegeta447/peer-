import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  ServerCrash,
  Settings,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";

import { ProfileCompletionBar } from "@/components/profiles/ProfileCompletionBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export function DashboardPage() {
  const { profile, supabaseUser } = useAuthStore();

  const healthQuery = useQuery({
    queryKey: ["api-health"],
    queryFn: api.health,
  });

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: api.getMyProfile,
    retry: false,
  });

  const student = profileQuery.data;
  const displayName =
    student?.full_name ||
    profile?.full_name ||
    (supabaseUser?.user_metadata?.full_name as string | undefined) ||
    supabaseUser?.email ||
    "Student";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge className="mb-2">Student Dashboard</Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Welcome, {displayName}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Track your profile readiness, teaching & learning skills, and live API health.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/settings">
            <Button variant="outline" size="sm">
              <Settings className="h-4 w-4" />
              Edit Profile
            </Button>
          </Link>
          <Link to="/onboarding">
            <Button size="sm">
              <Sparkles className="h-4 w-4" />
              {student?.onboarding_completed ? "Review Setup" : "Complete Onboarding"}
            </Button>
          </Link>
        </div>
      </div>

      {/* Real Stats Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Profile Completion</p>
          <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
            {student ? `${student.completion_percentage}%` : "—"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Total XP</p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-2xl font-bold text-[var(--fg)]">
            <Award className="h-5 w-5 text-[var(--primary)]" />
            {student ? student.total_xp : "—"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Sessions Completed</p>
          <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
            {student ? student.sessions_completed : "—"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-fg)]">Learning Hours</p>
          <p className="mt-2 text-2xl font-bold text-[var(--fg)]">
            {student ? (student.total_learning_minutes / 60).toFixed(1) : "—"}
          </p>
        </Card>
      </div>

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

      {/* Skills Teaching & Learning */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
              <BookOpen className="h-4 w-4 text-[var(--primary)]" />
              Skills You’re Teaching
            </div>
            <Link to="/settings" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Manage
            </Link>
          </div>
          {profileQuery.isLoading ? (
            <Skeleton className="h-8 w-48" />
          ) : student && student.teach_skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {student.teach_skills.map((skill) => (
                <Badge key={skill.skill_id}>
                  {skill.name} · {skill.proficiency_level}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted-fg)]">
              No teaching skills added yet. Add skills in Settings or Onboarding to unlock reciprocal
              matching.
            </p>
          )}
        </Card>

        <Card className="space-y-3 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              Skills You’re Learning
            </div>
            <Link to="/settings" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Manage
            </Link>
          </div>
          {profileQuery.isLoading ? (
            <Skeleton className="h-8 w-48" />
          ) : student && student.learn_skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {student.learn_skills.map((skill) => (
                <Badge key={skill.skill_id} variant="outline">
                  {skill.name}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--muted-fg)]">
              No learning goals selected yet. Pick skills you want to learn so PeerLoop can match
              you with mentors and study buddies.
            </p>
          )}
        </Card>
      </div>

      {/* System & Auth Status */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
            <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
            Verified Account Status
          </div>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-fg)]">Email</dt>
              <dd className="truncate font-medium text-[var(--fg)]">
                {student?.email || profile?.email || supabaseUser?.email || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-fg)]">Backend JWT Check</dt>
              <dd>
                {profile || student ? (
                  <Badge variant="success">Verified</Badge>
                ) : (
                  <Badge variant="warning">Pending backend config</Badge>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-fg)]">Onboarding</dt>
              <dd>
                <Badge variant={student?.onboarding_completed ? "success" : "secondary"}>
                  {student?.onboarding_completed ? "Complete" : "Incomplete"}
                </Badge>
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-3 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
            <Clock className="h-4 w-4 text-[var(--primary)]" />
            Live Backend Health
          </div>
          {healthQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-52" />
            </div>
          ) : healthQuery.isError || !healthQuery.data ? (
            <div className="flex items-center gap-2 text-xs text-[var(--destructive)]">
              <ServerCrash className="h-4 w-4 shrink-0" />
              Backend API unreachable. Start FastAPI on port 8000 to verify live connectivity.
            </div>
          ) : (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted-fg)]">API Status</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-[var(--fg)]">
                  <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                  {healthQuery.data.status} (v{healthQuery.data.version})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted-fg)]">Database</dt>
                <dd>
                  <Badge variant={healthQuery.data.database === "connected" ? "success" : "warning"}>
                    {healthQuery.data.database}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted-fg)]">JWT Verification</dt>
                <dd className="inline-flex items-center gap-1 text-xs font-medium">
                  {healthQuery.data.auth_verification_configured ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                      Configured
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 text-amber-500" />
                      Not configured
                    </>
                  )}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      </div>
    </div>
  );
}
