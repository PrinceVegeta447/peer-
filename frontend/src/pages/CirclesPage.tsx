import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Globe,
  Lock,
  MessageSquare,
  Plus,
  Search,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";

export function CirclesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [scope, setScope] = useState<"all" | "mine">("all");
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["circles", scope, q],
    queryFn: () => api.listCircles({ scope, q: q.trim() || undefined }),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3 || topic.trim().length < 2) {
      toast.error("Please enter a circle name and topic.");
      return;
    }
    setCreating(true);
    try {
      const circle = await api.createCircle({
        name: name.trim(),
        topic: topic.trim(),
        description: description.trim() || undefined,
        is_public: isPublic,
      });
      toast.success("Study circle created!");
      setCreateOpen(false);
      setName("");
      setTopic("");
      setDescription("");
      setIsPublic(true);
      queryClient.invalidateQueries({ queryKey: ["circles"] });
      navigate(`/circles/${circle.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create circle.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (circleId: string) => {
    setJoiningId(circleId);
    try {
      await api.joinCircle(circleId);
      toast.success("Joined study circle!");
      queryClient.invalidateQueries({ queryKey: ["circles"] });
      navigate(`/circles/${circleId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not join circle.");
    } finally {
      setJoiningId(null);
    }
  };

  const circles = query.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="secondary" className="mb-2">
            <UsersRound className="h-3.5 w-3.5" />
            Peer Cohorts
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Study Circles
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Join topic-based learning groups for discussions, accountability, and shared sessions.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Circle
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {(
            [
              { key: "all", label: "Explore All" },
              { key: "mine", label: "My Circles" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setScope(item.key)}
              className={cn(
                "rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                scope === item.key
                  ? "bg-[var(--primary)] text-white"
                  : "bg-[var(--surface-muted)] text-[var(--muted-fg)] hover:text-[var(--fg)]"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-fg)]" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search circles by name or topic..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Grid */}
      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <QueryErrorState
          title="Could not load study circles"
          message={
            query.error instanceof Error
              ? query.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : circles.length === 0 ? (
        <Card className="py-16 text-center">
          <UsersRound className="mx-auto h-9 w-9 text-[var(--muted-fg)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--fg)]">
            {scope === "mine" ? "You haven't joined any circles yet" : "No study circles found"}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Start a cohort for your favorite topic like DSA Prep, UI/UX Critique, or ML Papers.
          </p>
          <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create First Circle
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {circles.map((c) => (
            <Card
              key={c.id}
              className="flex h-full flex-col justify-between p-5 transition-colors hover:border-[var(--primary)]/40"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <Badge>{c.topic}</Badge>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-fg)]">
                    {c.is_public ? (
                      <>
                        <Globe className="h-3 w-3" /> Public
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" /> Private
                      </>
                    )}
                  </span>
                </div>

                <Link
                  to={`/circles/${c.id}`}
                  className="block text-base font-bold text-[var(--fg)] hover:text-[var(--primary)]"
                >
                  {c.name}
                </Link>

                {c.description && (
                  <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted-fg)]">
                    {c.description}
                  </p>
                )}
              </div>

              <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-3">
                <div className="flex items-center justify-between text-xs text-[var(--muted-fg)]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {c.member_count} {c.member_count === 1 ? "member" : "members"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {c.post_count} {c.post_count === 1 ? "post" : "posts"}
                  </span>
                </div>

                {c.is_member ? (
                  <Link to={`/circles/${c.id}`} className="block">
                    <Button variant="outline" size="sm" className="w-full">
                      Open Circle
                    </Button>
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    className="w-full"
                    isLoading={joiningId === c.id}
                    onClick={() => handleJoin(c.id)}
                  >
                    Join Circle
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setCreateOpen(false)}
        >
          <Card
            className="w-full max-w-md space-y-4 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--fg)]">Create Study Circle</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="circle-name">Circle Name</Label>
                <Input
                  id="circle-name"
                  required
                  minLength={3}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., DSA Prep Squad"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="circle-topic">Topic</Label>
                <Input
                  id="circle-topic"
                  required
                  minLength={2}
                  maxLength={80}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Algorithms, UI/UX Design"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="circle-desc">Description (optional)</Label>
                <textarea
                  id="circle-desc"
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share goals, weekly rhythm, or what members will learn together..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--fg)]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                Public circle (anyone on PeerLoop can discover & join)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={creating}>
                  Create Circle
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
