import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Compass, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";

import { StudentMatchCard } from "@/components/matching/StudentMatchCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { api } from "@/services/api";
import type { MatchStudent } from "@/types/matching";
import type { LearningMode, TimeSlot } from "@/types/profile";

export function ExplorePage() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [skill, setSkill] = useState("");
  const [college, setCollege] = useState("");
  const [language, setLanguage] = useState("");
  const [availability, setAvailability] = useState<TimeSlot | "">("");
  const [learningMode, setLearningMode] = useState<LearningMode | "">("");
  const [sort, setSort] = useState<"compatibility" | "rating" | "recent">("compatibility");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["discovery-users", q, skill, college, language, availability, learningMode, sort, page],
    queryFn: () =>
      api.searchUsers({
        q: q.trim() || undefined,
        skill: skill.trim() || undefined,
        college: college.trim() || undefined,
        language: language.trim() || undefined,
        availability: availability || undefined,
        learning_mode: learningMode || undefined,
        sort,
        page,
        page_size: 9,
      }),
  });

  const handleConnect = async (student: MatchStudent) => {
    setBusyId(student.user_id);
    try {
      await api.sendConnectionRequest(student.user_id);
      toast.success(`Connection request sent to ${student.full_name}.`);
      queryClient.invalidateQueries({ queryKey: ["discovery-users"] });
      queryClient.invalidateQueries({ queryKey: ["matches"] });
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
      queryClient.invalidateQueries({ queryKey: ["discovery-users"] });
      queryClient.invalidateQueries({ queryKey: ["connections"] });
      queryClient.invalidateQueries({ queryKey: ["connection-requests"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not accept request.");
    } finally {
      setBusyId(null);
    }
  };

  const data = query.data;
  const hasFilters = Boolean(
    q.trim() || skill.trim() || college.trim() || language.trim() || availability || learningMode
  );
  const clearFilters = () => {
    setQ("");
    setSkill("");
    setCollege("");
    setLanguage("");
    setAvailability("");
    setLearningMode("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          <Compass className="h-3.5 w-3.5" />
          Student Marketplace
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
          Explore Students
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">
          Search across colleges, skills, languages, and schedules to discover peers.
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-fg)]" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, bio, course, or skill..."
              className="pl-9"
            />
          </div>
          <select
            value={sort}
            aria-label="Sort students"
            onChange={(e) => setSort(e.target.value as "compatibility" | "rating" | "recent")}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
          >
            <option value="compatibility">Sort: Compatibility</option>
            <option value="rating">Sort: Highest Rating</option>
            <option value="recent">Sort: Recently Active</option>
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            placeholder="Skill"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="College"
            value={college}
            onChange={(e) => {
              setCollege(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Language"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setPage(1);
            }}
          />
          <select
            value={availability}
            aria-label="Filter by availability"
            onChange={(e) => {
              setAvailability(e.target.value as TimeSlot | "");
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
          >
            <option value="">Any availability</option>
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="evening">Evening</option>
            <option value="night">Night</option>
          </select>
          <select
            value={learningMode}
            aria-label="Filter by learning mode"
            onChange={(e) => {
              setLearningMode(e.target.value as LearningMode | "");
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
          >
            <option value="">Any mode</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="both">Both</option>
          </select>
        </div>
        {hasFilters && (
          <div className="flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <QueryErrorState
          title="Could not load students"
          message={
            query.error instanceof Error
              ? query.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : !data || data.items.length === 0 ? (
        <Card className="py-16 text-center">
          <Compass className="mx-auto h-8 w-8 text-[var(--muted-fg)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--fg)]">No students matched</h2>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Adjust your search terms or clear filters to explore more peers.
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
                Page {data.page} of {data.total_pages} ({data.total} students)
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
