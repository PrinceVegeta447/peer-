import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, ServerCrash, ShieldCheck, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, Skeleton } from "@/components/ui/card";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export function DashboardPage() {
  const { profile, supabaseUser } = useAuthStore();
  const displayName =
    profile?.full_name ||
    (supabaseUser?.user_metadata?.full_name as string | undefined) ||
    supabaseUser?.email ||
    "Student";

  const { data: health, isLoading, isError } = useQuery({
    queryKey: ["api-health"],
    queryFn: api.health,
  });

  return (
    <div className="space-y-6">
      <div>
        <Badge className="mb-2">Phase 1 Workspace</Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
          Welcome, {displayName}
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">
          Your authenticated session is active. Full matching, sessions, messaging, and Recharts
          learning analytics connect in Phases 2–6.
        </p>
      </div>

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
                {profile?.email || supabaseUser?.email || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-fg)]">Backend JWT Check</dt>
              <dd>
                {profile ? (
                  <Badge variant="success">Verified</Badge>
                ) : (
                  <Badge variant="warning">Pending backend config</Badge>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-fg)]">Onboarding</dt>
              <dd>
                <Badge variant={profile?.onboarding_completed ? "success" : "secondary"}>
                  {profile?.onboarding_completed ? "Complete" : "Phase 2 flow"}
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
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-52" />
            </div>
          ) : isError || !health ? (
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
                  {health.status} (v{health.version})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted-fg)]">Database</dt>
                <dd>
                  <Badge variant={health.database === "connected" ? "success" : "warning"}>
                    {health.database}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted-fg)]">JWT Verification</dt>
                <dd className="inline-flex items-center gap-1 text-xs font-medium">
                  {health.auth_verification_configured ? (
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
