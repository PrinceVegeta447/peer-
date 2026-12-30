import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Globe,
  Lock,
  LogOut,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export function CircleDetailPage() {
  const { circleId } = useParams<{ circleId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");

  const [postBody, setPostBody] = useState("");
  const [linkedSessionId, setLinkedSessionId] = useState("");
  const [posting, setPosting] = useState(false);
  const [busy, setBusy] = useState(false);

  const circleQuery = useQuery({
    queryKey: ["circle-detail", circleId],
    queryFn: () => api.getCircleDetail(circleId!),
    enabled: Boolean(circleId),
  });

  const sessionsQuery = useQuery({
    queryKey: ["sessions", "mine"],
    queryFn: () => api.listSessions("mine"),
    enabled: Boolean(circleQuery.data?.is_member),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["circle-detail", circleId] });
    queryClient.invalidateQueries({ queryKey: ["circles"] });
  };

  const handleJoin = async () => {
    if (!circleId) return;
    setBusy(true);
    try {
      await api.joinCircle(circleId);
      toast.success("Joined study circle!");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not join circle.");
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!circleId || !window.confirm("Leave this study circle?")) return;
    setBusy(true);
    try {
      await api.leaveCircle(circleId);
      toast.success("Left study circle.");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not leave circle.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCircle = async () => {
    if (!circleId || !window.confirm("Delete this study circle and all posts permanently?")) return;
    setBusy(true);
    try {
      await api.deleteCircle(circleId);
      toast.success("Study circle deleted.");
      queryClient.invalidateQueries({ queryKey: ["circles"] });
      navigate("/circles");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete circle.");
    } finally {
      setBusy(false);
    }
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!circleId || postBody.trim().length < 2) return;
    setPosting(true);
    try {
      await api.createCirclePost(circleId, {
        body: postBody.trim(),
        session_id: linkedSessionId || undefined,
      });
      setPostBody("");
      setLinkedSessionId("");
      toast.success("Post published!");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPosting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!circleId || !window.confirm("Delete this post?")) return;
    try {
      await api.deleteCirclePost(circleId, postId);
      toast.success("Post deleted.");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete post.");
    }
  };

  if (circleQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (circleQuery.isError || !circleQuery.data) {
    return (
      <div className="space-y-4">
        <Link
          to="/circles"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted-fg)] hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Study Circles
        </Link>
        <QueryErrorState
          title="Could not open study circle"
          message={
            circleQuery.error instanceof Error
              ? circleQuery.error.message
              : "This circle may be private or no longer exist."
          }
          onRetry={() => circleQuery.refetch()}
        />
      </div>
    );
  }

  const c = circleQuery.data;
  const isOwner = c.my_role === "owner";

  return (
    <div className="space-y-6">
      <Link
        to="/circles"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted-fg)] hover:text-[var(--fg)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Study Circles
      </Link>

      {/* Circle Header */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{c.topic}</Badge>
              <Badge variant="outline">
                {c.is_public ? (
                  <>
                    <Globe className="h-3 w-3" /> Public
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" /> Private
                  </>
                )}
              </Badge>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[var(--fg)] sm:text-3xl">{c.name}</h1>
            {c.description && (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--fg)]/85">
                {c.description}
              </p>
            )}
            <p className="mt-2 text-xs text-[var(--muted-fg)]">
              Created by {c.creator_name} · {c.member_count}{" "}
              {c.member_count === 1 ? "member" : "members"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {!c.is_member ? (
              <Button isLoading={busy} onClick={handleJoin}>
                Join Circle
              </Button>
            ) : isOwner ? (
              <Button variant="outline" size="sm" isLoading={busy} onClick={handleDeleteCircle}>
                <Trash2 className="h-4 w-4 text-[var(--destructive)]" />
                Delete Circle
              </Button>
            ) : (
              <Button variant="outline" size="sm" isLoading={busy} onClick={handleLeave}>
                <LogOut className="h-4 w-4" />
                Leave Circle
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Discussion Feed */}
        <div className="space-y-4 lg:col-span-8">
          {c.is_member && (
            <Card className="p-5">
              <form onSubmit={handlePost} className="space-y-3">
                <textarea
                  rows={3}
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  maxLength={2000}
                  placeholder="Share study notes, ask a question, or announce a cohort session..."
                  className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--fg)] focus:border-[var(--primary)] focus:outline-none"
                />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <select
                    value={linkedSessionId}
                    onChange={(e) => setLinkedSessionId(e.target.value)}
                    aria-label="Link a learning session (optional)"
                    className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--fg)] sm:max-w-xs"
                  >
                    <option value="">No linked session (optional)</option>
                    {(sessionsQuery.data ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={postBody.trim().length < 2}
                    isLoading={posting}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Post
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {c.posts.length === 0 ? (
            <Card className="py-12 text-center text-xs text-[var(--muted-fg)]">
              No discussions yet. {c.is_member ? "Be the first to share an update!" : "Join this circle to post."}
            </Card>
          ) : (
            c.posts.map((post) => {
              const canDelete = isOwner || post.author_id === currentUserId;
              return (
                <Card key={post.id} className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-[11px] font-bold text-[var(--primary)]">
                        {post.author_avatar_url ? (
                          <img
                            src={post.author_avatar_url}
                            alt={post.author_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(post.author_name)
                        )}
                      </div>
                      <div>
                        <Link
                          to={`/students/${post.author_id}`}
                          className="text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
                        >
                          {post.author_name}
                        </Link>
                        <p className="text-[11px] text-[var(--muted-fg)]">
                          {new Date(post.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeletePost(post.id)}
                        aria-label="Delete post"
                        className="h-8 w-8 text-[var(--muted-fg)] hover:text-[var(--destructive)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>

                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--fg)]/90">
                    {post.body}
                  </p>

                  {post.session_id && (
                    <Link
                      to={`/sessions/${post.session_id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-1.5 text-xs font-medium text-[var(--primary)] hover:border-[var(--primary)]/40"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Linked Session: {post.session_title || "View Session"}
                    </Link>
                  )}
                </Card>
              );
            })
          )}
        </div>

        {/* Members Sidebar */}
        <Card className="h-fit space-y-3 p-5 lg:col-span-4">
          <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fg)]">
            <Users className="h-4 w-4 text-[var(--primary)]" />
            Members ({c.members.length})
          </h2>
          <ul className="space-y-2.5">
            {c.members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-2 text-xs">
                <Link
                  to={`/students/${m.user_id}`}
                  className="flex min-w-0 items-center gap-2.5 hover:text-[var(--primary)]"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-[10px] font-bold text-[var(--primary)]">
                    {m.avatar_url ? (
                      <img src={m.avatar_url} alt={m.full_name} className="h-full w-full object-cover" />
                    ) : (
                      getInitials(m.full_name)
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--fg)]">{m.full_name}</p>
                    {m.college && (
                      <p className="truncate text-[10px] text-[var(--muted-fg)]">{m.college}</p>
                    )}
                  </div>
                </Link>
                <Badge variant={m.role === "owner" ? "default" : "secondary"} className="capitalize">
                  {m.role}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
