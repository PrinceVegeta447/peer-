import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CheckCheck, MessageSquare, Send } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import type { MessageItem } from "@/types/messaging";

export function MessagesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");

  const [activeId, setActiveId] = useState<string | null>(searchParams.get("c"));
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const convsQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: api.listConversations,
  });

  const connsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: api.getConnections,
  });

  const messagesQuery = useQuery({
    queryKey: ["messages", activeId],
    queryFn: () => api.listMessages(activeId!),
    enabled: Boolean(activeId),
  });

  // If navigated with ?peer=<userId>, open/create that conversation automatically
  useEffect(() => {
    const peerParam = searchParams.get("peer");
    if (!peerParam) return;
    api
      .openConversationWithPeer(peerParam)
      .then((conv) => {
        setActiveId(conv.id);
        setSearchParams({ c: conv.id }, { replace: true });
        queryClient.invalidateQueries({ queryKey: ["conversations"] });
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Could not open conversation.");
      });
  }, [searchParams, setSearchParams, queryClient]);

  // Supabase Realtime subscription for the active conversation
  useEffect(() => {
    if (!supabase || !activeId) return;
    const channel = supabase
      .channel(`messages:${activeId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["messages", activeId] });
          queryClient.invalidateQueries({ queryKey: ["conversations"] });
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [activeId, queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messagesQuery.data?.length]);

  const handleStartChatWithConnection = async (peerId: string) => {
    try {
      const conv = await api.openConversationWithPeer(peerId);
      setActiveId(conv.id);
      setSearchParams({ c: conv.id });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open conversation.");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    const body = draft.trim();
    if (!body) return;

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: MessageItem = {
      id: tempId,
      conversation_id: activeId,
      sender_id: currentUserId,
      body,
      read_at: null,
      created_at: new Date().toISOString(),
      pending: true,
    };

    // Optimistic UI update
    const previous = queryClient.getQueryData<MessageItem[]>(["messages", activeId]) ?? [];
    queryClient.setQueryData<MessageItem[]>(["messages", activeId], [...previous, optimisticMsg]);
    setDraft("");
    setSending(true);

    try {
      const saved = await api.sendMessage(activeId, body);
      queryClient.setQueryData<MessageItem[]>(["messages", activeId], (curr = []) =>
        curr.map((m) => (m.id === tempId ? saved : m))
      );
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    } catch (err) {
      // Rollback optimistic message on failure
      queryClient.setQueryData<MessageItem[]>(["messages", activeId], previous);
      setDraft(body);
      toast.error(err instanceof Error ? err.message : "Failed to send message. Rolled back.");
    } finally {
      setSending(false);
    }
  };

  const conversations = convsQuery.data ?? [];
  const activeConv = conversations.find((c) => c.id === activeId) ?? null;
  const messages = messagesQuery.data ?? [];

  const connectedPeerIds = new Set(conversations.map((c) => c.peer.user_id));
  const unstartedConnections = (connsQuery.data ?? []).filter(
    (conn) => !connectedPeerIds.has(conn.peer.user_id)
  );

  return (
    <div className="space-y-4">
      <div>
        <Badge variant="secondary" className="mb-2">
          <MessageSquare className="h-3.5 w-3.5" />
          1:1 Real-Time Chat
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">Messages</h1>
      </div>

      <Card className="grid h-[calc(100vh-14rem)] min-h-[520px] overflow-hidden p-0 md:grid-cols-12">
        {/* Conversation list */}
        <div
          className={cn(
            "flex flex-col border-r border-[var(--border)] md:col-span-4",
            activeId && "hidden md:flex"
          )}
        >
          <div className="border-b border-[var(--border)] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
            Conversations ({conversations.length})
          </div>

          <div className="flex-1 overflow-y-auto">
            {convsQuery.isLoading ? (
              <div className="space-y-2 p-3">
                <Skeleton className="h-14 rounded-xl" />
                <Skeleton className="h-14 rounded-xl" />
              </div>
            ) : conversations.length === 0 && unstartedConnections.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--muted-fg)]">
                Connect with a student first to start a 1:1 conversation.
              </div>
            ) : (
              <>
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setActiveId(conv.id);
                      setSearchParams({ c: conv.id });
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 border-b border-[var(--border)] px-4 py-3 text-left transition-colors hover:bg-[var(--surface-muted)] cursor-pointer",
                      conv.id === activeId && "bg-[var(--accent-soft)]/60"
                    )}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--primary)]">
                      {getInitials(conv.peer.full_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--fg)]">
                          {conv.peer.full_name}
                        </p>
                        {conv.unread_count > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[10px] font-bold text-white">
                            {conv.unread_count}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-[var(--muted-fg)]">
                        {conv.last_message_preview || "Start chatting…"}
                      </p>
                    </div>
                  </button>
                ))}

                {unstartedConnections.length > 0 && (
                  <div className="border-t border-[var(--border)] p-3">
                    <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                      Start a new chat
                    </p>
                    <div className="space-y-1">
                      {unstartedConnections.map((conn) => (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => handleStartChatWithConnection(conn.peer.user_id)}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[10px] font-bold">
                            {getInitials(conn.peer.full_name)}
                          </div>
                          <span className="truncate">{conn.peer.full_name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Thread pane */}
        <div
          className={cn(
            "flex flex-col md:col-span-8",
            !activeId && "hidden md:flex"
          )}
        >
          {!activeId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="h-8 w-8 text-[var(--muted-fg)]" />
              <p className="mt-3 text-sm font-medium text-[var(--fg)]">Select a conversation</p>
              <p className="mt-1 text-xs text-[var(--muted-fg)]">
                Choose a connected peer from the left to exchange messages.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  onClick={() => setActiveId(null)}
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--primary)]">
                  {getInitials(activeConv?.peer.full_name)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--fg)]">
                    {activeConv?.peer.full_name || "Conversation"}
                  </p>
                  <p className="text-[11px] text-[var(--muted-fg)]">
                    {supabase ? "Realtime active" : "Polling mode (Supabase Realtime unconfigured)"}
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messagesQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-10 w-2/3 rounded-xl" />
                    <Skeleton className="ml-auto h-10 w-1/2 rounded-xl" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-xs text-[var(--muted-fg)]">
                    No messages yet. Say hello and propose a learning session!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === currentUserId;
                    return (
                      <div
                        key={msg.id}
                        className={cn("flex flex-col", isMine ? "items-end" : "items-start")}
                      >
                        <div
                          className={cn(
                            "max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                            isMine
                              ? "bg-[var(--primary)] text-white"
                              : "bg-[var(--surface-muted)] text-[var(--fg)]",
                            msg.pending && "opacity-70"
                          )}
                        >
                          {msg.body}
                        </div>
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--muted-fg)]">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          {isMine &&
                            (msg.read_at ? (
                              <CheckCheck className="h-3 w-3 text-[var(--primary)]" />
                            ) : (
                              <Check className="h-3 w-3" />
                            ))}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-[var(--border)] p-3"
              >
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  maxLength={2000}
                />
                <Button type="submit" size="icon" disabled={!draft.trim() || sending} aria-label="Send message">
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
