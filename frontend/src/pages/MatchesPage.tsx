import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, ChevronLeft, ChevronRight, RotateCcw, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";

import { StudentMatchCard } from "@/components/matching/StudentMatchCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { MatchMode, MatchStudent } from "@/types/matching";
import type { LearningMode } from "@/types/profile";

export function MatchesPage() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<MatchMode>("skill_exchange");
  const [skill, setSkill] = useState("");
  const [language, setLanguage] = useState("");
  const [learningMode, setLearningMode] = useState<LearningMode | "">("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const matchesQuery = useQuery({
    queryKey: ["matches", mode, skill, language, learningMode, page],
    queryFn: () =>
      api.getMatches({
        mode,
        skill: skill.trim() || undefined,
        language: language.trim() || undefined,
        learning_mode: learningMode || undefined,
        exclude_connected: true,
        page,
        page_size: 9,
      }),
  });

  const handleConnect = async (student: MatchStudent) => {
    setBusyId(student.user_id);
    try {
      await api.sendConnectionRequest(student.user_id);
      toast.success(`Connection request sent to ${student.full_name}.`);
      queryClient.invalidateQueries({ queryKey: ["matches"] });
      queryClient.invalidateQueries({ queryKey: ["discovery-users"] });
      queryClient.invalidateQueries({ queryKey: ["connection-requests"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (requestId: string) => {
    setBusyId(requestId);
    try {
      await api.actOnConnectionRequest(requestId, "accept");
      toast.success("Connection accepted!");
      queryClient.invalidateQueries({ queryKey: ["matches"] });
      queryClient.invalidateQueries({ queryKey: ["connections"] });
      queryClient.invalidateQueries({ queryKey: ["connection-requests"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not accept request.");
    } finally {
      setBusyId(null);
    }
  };

  const data = matchesQuery.data;
  const hasFilters = Boolean(skill.trim() || language.trim() || learningMode);
  const clearFilters = () => {
    setSkill("");
    setLanguage("");
    setLearningMode("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge className="mb-2">
            <Sparkles className="h-3.5 w-3.5" />
            Smart Matching Engine
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Find Learning Partners
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Deterministic 0–100 compatibility scoring across skills, schedule, language, and
            learning style.
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("skill_exchange");
              setPage(1);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              mode === "skill_exchange"
                ? "bg-[var(--primary)] text-white"
                : "text-[var(--muted-fg)] hover:text-[var(--fg)]"
            )}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Skill Exchange
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("study_partner");
              setPage(1);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              mode === "study_partner"
                ? "bg-[var(--primary)] text-white"
                : "text-[var(--muted-fg)] hover:text-[var(--fg)]"
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Study Together
          </button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            placeholder="Filter by skill (e.g., Python, Figma)"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter by language (e.g., English)"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setPage(1);
            }}
          />
          <select
            value={learningMode}
            aria-label="Filter by learning mode"
            onChange={(e) => {
              setLearningMode(e.target.value as LearningMode | "");
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
          >
            <option value="">All learning modes</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="both">Both</option>
          </select>
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {matchesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : matchesQuery.isError ? (
        <QueryErrorState
          title="Could not load partner matches"
          message={
            matchesQuery.error instanceof Error
              ? matchesQuery.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => matchesQuery.refetch()}
          isRetrying={matchesQuery.isFetching}
        />
      ) : !data || data.items.length === 0 ? (
        <Card className="py-16 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[var(--muted-fg)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--fg)]">No matches found yet</h2>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Try clearing filters, switching modes, or adding more skills in Settings.
          </p>
          {hasFilters && (
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.items.map((student) => (
              <StudentMatchCard
                key={student.user_id}
                student={student}
                onConnect={handleConnect}
                onAcceptRequest={handleAccept}
                isBusy={
                  busyId === student.user_id || busyId === student.connection_request_id
                }
              />
            ))}
          </div>

          {data.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
              <p className="text-xs text-[var(--muted-fg)]">
                Showing page {data.page} of {data.total_pages} ({data.total} partners)
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.page >= data.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
