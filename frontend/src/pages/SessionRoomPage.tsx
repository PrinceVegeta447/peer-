import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Focus,
  KanbanSquare,
  Maximize2,
  MessageSquare,
  Minimize2,
  NotebookPen,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Send,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";

import { CollaborativeCodeEditor } from "@/components/sessions/CollaborativeCodeEditor";
import { CollaborativeWhiteboard } from "@/components/sessions/CollaborativeWhiteboard";
import { InviteMembersModal } from "@/components/sessions/InviteMembersModal";
import { MockInterviewPanel } from "@/components/sessions/MockInterviewPanel";
import { SessionKanbanBoard } from "@/components/sessions/SessionKanbanBoard";
import { WebRTCRoomStage } from "@/components/sessions/WebRTCRoomStage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { supabase } from "@/lib/supabase";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

type FocusPreset = "open" | 25 | 50;

interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}

function formatDuration(seconds: number): string {
  const abs = Math.max(0, Math.floor(seconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function FocusRing({ percentage }: { percentage: number }) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const strokeColor = clamped >= 85 ? "#34d399" : clamped >= 65 ? "#818cf8" : "#fbbf24";

  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
      <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4.5" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-white">{clamped}%</span>
    </div>
  );
}

export function SessionRoomPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");

  const [theaterMode, setTheaterMode] = useState(false);
  const [stageView, setStageView] = useState<
    "video" | "whiteboard" | "code" | "tasks" | "interview" | "split"
  >("video");
  const [splitTool, setSplitTool] = useState<"whiteboard" | "code" | "tasks" | "interview">("code");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesSynced, setNotesSynced] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [completing, setCompleting] = useState(false);

  // Side panel tab: Shared Notes vs Live Room Chat
  const [sideTab, setSideTab] = useState<"notes" | "chat">("notes");
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [unreadChat, setUnreadChat] = useState(0);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const sideTabRef = useRef<"notes" | "chat">("notes");
  sideTabRef.current = sideTab;

  // Focus Mode state (honest tab-visibility + window-focus tracker, zero webcam tracking)
  const [focusMode, setFocusMode] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [focusPreset, setFocusPreset] = useState<FocusPreset>(25);
  const [focusedSec, setFocusedSec] = useState(0);
  const [awaySec, setAwaySec] = useState(0);
  const [distractions, setDistractions] = useState(0);
  const [peerFocusMap, setPeerFocusMap] = useState<Record<string, number>>({});
  const wasAwayRef = useRef(false);

  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const broadcastTimerRef = useRef<number | null>(null);
  const notesCloudTimerRef = useRef<number | null>(null);
  const storageKey = sessionId ? `peerloop-room-notes-${sessionId}` : "";

  const roomQuery = useQuery({
    queryKey: ["session-room", sessionId],
    queryFn: () => api.getSessionRoom(sessionId!),
    enabled: Boolean(sessionId),
    retry: false,
  });

  useEffect(() => {
    if (!storageKey || !sessionId) return;
    const saved = localStorage.getItem(storageKey);
    if (saved) setNotes(saved);

    api
      .getSessionSnapshots(sessionId)
      .then((snaps) => {
        const noteSnap = snaps.find((s) => s.kind === "notes");
        if (!noteSnap) return;
        const parsed = JSON.parse(noteSnap.payload_json) as { text?: string };
        if (typeof parsed.text === "string" && parsed.text.length > (saved?.length ?? 0)) {
          setNotes(parsed.text);
          localStorage.setItem(storageKey, parsed.text);
        }
      })
      .catch(() => {
        // Offline or migration pending
      });
  }, [storageKey, sessionId]);

  // Live session elapsed timer
  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Real Focus Mode tracker (active tab visibility + focus vs. away time)
  useEffect(() => {
    if (!focusMode || focusPaused) return;
    const id = window.setInterval(() => {
      const isFocusedNow = document.visibilityState === "visible" && document.hasFocus();
      if (isFocusedNow) {
        setFocusedSec((v) => v + 1);
        wasAwayRef.current = false;
      } else {
        setAwaySec((v) => v + 1);
        if (!wasAwayRef.current) {
          wasAwayRef.current = true;
          setDistractions((d) => d + 1);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusMode, focusPaused]);

  const totalTracked = focusedSec + awaySec;
  const focusPercentage = totalTracked === 0 ? 100 : Math.round((focusedSec / totalTracked) * 100);
  const targetRemaining =
    typeof focusPreset === "number" ? Math.max(0, focusPreset * 60 - focusedSec) : null;

  // Broadcast Focus % to peers every 5 seconds while Focus Mode is active
  useEffect(() => {
    if (!focusMode || !userId || !channelRef.current) return;
    const sendFocus = () => {
      channelRef.current?.send({
        type: "broadcast",
        event: "focus_update",
        payload: { from: userId, pct: focusPercentage },
      });
    };
    sendFocus();
    const id = window.setInterval(sendFocus, 5000);
    return () => window.clearInterval(id);
  }, [focusMode, focusPercentage, userId]);

  // Real-time shared notes & peer focus sync via Supabase Realtime Broadcast
  useEffect(() => {
    if (!supabase || !sessionId || !roomQuery.data) return;
    const channel = supabase.channel(`session-room:${sessionId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "notes_update" }, (payload) => {
        const nextText = typeof payload.payload?.text === "string" ? payload.payload.text : null;
        if (nextText !== null) {
          setNotes(nextText);
          if (storageKey) localStorage.setItem(storageKey, nextText);
        }
      })
      .on("broadcast", { event: "focus_update" }, (payload) => {
        const fromId = typeof payload.payload?.from === "string" ? payload.payload.from : "";
        const pct = typeof payload.payload?.pct === "number" ? payload.payload.pct : null;
        if (fromId && pct !== null) {
          setPeerFocusMap((prev) => ({ ...prev, [fromId]: pct }));
        }
      })
      .on("broadcast", { event: "members_updated" }, () => {
        queryClient.invalidateQueries({ queryKey: ["session-room", sessionId] });
      })
      .on("broadcast", { event: "room_chat" }, ({ payload }) => {
        if (!payload?.text || !payload?.id) return;
        const incoming: RoomChatMessage = {
          id: String(payload.id),
          senderId: String(payload.senderId || ""),
          senderName: String(payload.senderName || "Member"),
          text: String(payload.text),
          timestamp: String(payload.timestamp || new Date().toISOString()),
        };
        setChatMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        if (sideTabRef.current !== "chat") {
          setUnreadChat((u) => u + 1);
        }
      })
      .subscribe((status) => {
        setNotesSynced(status === "SUBSCRIBED");
      });

    channelRef.current = channel;
    return () => {
      setNotesSynced(false);
      supabase?.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, roomQuery.data, storageKey, queryClient]);

  const handleNotesChange = (value: string) => {
    setNotes(value);
    if (storageKey) localStorage.setItem(storageKey, value);

    if (broadcastTimerRef.current) window.clearTimeout(broadcastTimerRef.current);
    broadcastTimerRef.current = window.setTimeout(() => {
      channelRef.current?.send({
        type: "broadcast",
        event: "notes_update",
        payload: { text: value },
      });
    }, 220);

    if (sessionId) {
      if (notesCloudTimerRef.current) window.clearTimeout(notesCloudTimerRef.current);
      notesCloudTimerRef.current = window.setTimeout(() => {
        api.saveSessionSnapshot(sessionId, "notes", JSON.stringify({ text: value })).catch(() => {});
      }, 2500);
    }
  };

  const resetFocusStats = () => {
    setFocusedSec(0);
    setAwaySec(0);
    setDistractions(0);
    wasAwayRef.current = false;
  };

  const handleToggleFocusMode = () => {
    const next = !focusMode;
    setFocusMode(next);
    if (next) {
      setFocusPaused(false);
      toast.success("Focus Mode enabled — tracking active tab focus time.");
    }
  };

  const handleDownloadNotes = () => {
    const blob = new Blob([notes || "No notes recorded."], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `peerloop-session-notes-${sessionId?.slice(0, 8) || "session"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (sideTab === "chat") {
      setUnreadChat(0);
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [sideTab, chatMessages.length]);

  const handleSendRoomChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatDraft.trim();
    if (!text || !roomQuery.data) return;
    const msg: RoomChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      senderId: userId,
      senderName: roomQuery.data.display_name,
      text,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, msg]);
    setChatDraft("");
    channelRef.current?.send({
      type: "broadcast",
      event: "room_chat",
      payload: msg,
    });
  };

  const handleCopyRoomLink = async () => {
    const link = `${window.location.origin}/sessions/${sessionId}/room`;
    await navigator.clipboard.writeText(link);
    toast.success("Room link copied to clipboard!");
  };

  const handleComplete = async () => {
    if (
      !sessionId ||
      !window.confirm("Mark this session completed? All participants will earn XP and can leave reviews.")
    ) {
      return;
    }
    setCompleting(true);
    try {
      await api.completeSession(sessionId);
      queryClient.invalidateQueries({ queryKey: ["session-detail", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      toast.success("Session completed! XP awarded.");
      navigate(`/sessions/${sessionId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete session.");
    } finally {
      setCompleting(false);
    }
  };

  const embedSrc = useMemo(() => {
    const room = roomQuery.data;
    if (!room || room.provider !== "daily" || !room.room_url) return "";
    return room.token ? `${room.room_url}?t=${encodeURIComponent(room.token)}` : room.room_url;
  }, [roomQuery.data]);

  if (roomQuery.isLoading) {
    return (
      <div className="flex min-h-screen flex-col gap-4 bg-[var(--bg)] p-6">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="flex-1 rounded-2xl" />
      </div>
    );
  }

  if (roomQuery.isError || !roomQuery.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
        <Card className="max-w-md space-y-4 p-8 text-center">
          <Video className="mx-auto h-10 w-10 text-[var(--muted-fg)]" />
          <h1 className="text-lg font-bold text-[var(--fg)]">Unable to enter session room</h1>
          <p className="text-sm text-[var(--muted-fg)]">
            {roomQuery.error instanceof Error
              ? roomQuery.error.message
              : "Only confirmed participants of an active session can access this room."}
          </p>
          <Link to={sessionId ? `/sessions/${sessionId}` : "/sessions"} className="inline-block">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Back to Session
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const room = roomQuery.data;

  return (
    <div
      className={cn(
        "flex h-screen flex-col overflow-hidden text-slate-100 transition-colors",
        focusMode ? "bg-[#05060b]" : "bg-[#0b0d13]"
      )}
    >
      {/* Studio Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#121620] px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={`/sessions/${room.session_id}`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-white">{room.title}</h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="truncate">{room.topic}</span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline capitalize">
                {room.provider === "webrtc" ? "Native PeerLoop Video" : "Daily Private Room"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Stage View Switcher: Video | Board | Code | Split */}
          <div
            className="inline-flex h-8 items-center rounded-lg border border-white/10 bg-white/5 p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label="Stage view mode"
          >
            {(
              [
                { id: "video", label: "Video", icon: Video },
                { id: "whiteboard", label: "Board", icon: PenTool },
                { id: "code", label: "Code", icon: Code2 },
                { id: "tasks", label: "Tasks", icon: KanbanSquare },
                { id: "interview", label: "Interview", icon: Briefcase },
                { id: "split", label: "Split", icon: Columns2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === "whiteboard" || id === "code" || id === "tasks" || id === "interview") {
                    setSplitTool(id);
                  }
                  setStageView(id);
                }}
                title={
                  id === "whiteboard"
                    ? "Whiteboard view"
                    : id === "code"
                      ? "Collaborative code editor"
                      : id === "tasks"
                        ? "Study task board"
                        : id === "interview"
                          ? "Mock interview mode"
                          : id === "split"
                            ? "Split view (tool + video)"
                            : "Video view"
                }
                aria-pressed={stageView === id}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-md px-2 transition-colors cursor-pointer",
                  stageView === id
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* Focus Mode Toggle with Live Focus % */}
          <button
            type="button"
            onClick={handleToggleFocusMode}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer",
              focusMode
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
            )}
          >
            <Focus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {focusMode ? `Focus ${focusPercentage}%` : "Focus Mode"}
            </span>
            <span className="sm:hidden">{focusMode ? `${focusPercentage}%` : "Focus"}</span>
          </button>

          {/* Invite Multiple Members Button (Host) */}
          {room.is_host && room.status !== "completed" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInviteOpen(true)}
              className="h-8 border-white/15 bg-white/5 text-slate-100 hover:bg-white/10"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Invite</span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleCopyRoomLink}
            className="h-8 w-8 text-slate-200 hover:bg-white/10"
            title="Copy session room link"
            aria-label="Copy session room link"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>

          <Badge className="hidden bg-indigo-500/20 text-indigo-200 sm:inline-flex">
            <Clock className="h-3 w-3" />
            {formatDuration(elapsedSec)}
          </Badge>

          {room.external_meeting_link && (
            <a
              href={room.external_meeting_link}
              target="_blank"
              rel="noreferrer"
              className="hidden h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 lg:inline-flex"
            >
              External
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setTheaterMode((v) => !v)}
            className="h-8 w-8 text-slate-200 hover:bg-white/10"
            aria-label={theaterMode ? "Show side panel" : "Expand video"}
          >
            {theaterMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>

          {room.is_host && room.status !== "completed" && (
            <Button size="sm" isLoading={completing} onClick={handleComplete} className="h-8">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Complete</span>
            </Button>
          )}
        </div>
      </header>

      {/* Main Split Studio */}
      <div className={cn("grid min-h-0 flex-1", theaterMode ? "grid-cols-1" : "lg:grid-cols-12")}>
        {/* Main Stage: Video, Collaborative Whiteboard, Code Editor, or Split (all kept mounted to preserve live call & sync) */}
        <div
          className={cn(
            "relative flex min-h-[420px] min-w-0 bg-black",
            !theaterMode && "lg:col-span-9",
            stageView === "split" ? "flex-col md:flex-row" : "flex-col"
          )}
        >
          {/* Collaborative Whiteboard Pane */}
          <div
            className={cn(
              "min-h-0 min-w-0",
              !(stageView === "whiteboard" || (stageView === "split" && splitTool === "whiteboard")) &&
                "hidden",
              stageView === "whiteboard" && "flex-1",
              stageView === "split" &&
                splitTool === "whiteboard" &&
                "flex-1 border-b border-white/10 md:border-b-0 md:border-r"
            )}
          >
            <CollaborativeWhiteboard sessionId={room.session_id} />
          </div>

          {/* Collaborative Code Editor Pane */}
          <div
            className={cn(
              "min-h-0 min-w-0",
              !(stageView === "code" || (stageView === "split" && splitTool === "code")) && "hidden",
              stageView === "code" && "flex-1",
              stageView === "split" &&
                splitTool === "code" &&
                "flex-1 border-b border-white/10 md:border-b-0 md:border-r"
            )}
          >
            <CollaborativeCodeEditor sessionId={room.session_id} displayName={room.display_name} />
          </div>

          {/* Collaborative Study Task Kanban Board Pane */}
          <div
            className={cn(
              "min-h-0 min-w-0",
              !(stageView === "tasks" || (stageView === "split" && splitTool === "tasks")) && "hidden",
              stageView === "tasks" && "flex-1",
              stageView === "split" &&
                splitTool === "tasks" &&
                "flex-1 border-b border-white/10 md:border-b-0 md:border-r"
            )}
          >
            <SessionKanbanBoard sessionId={room.session_id} displayName={room.display_name} />
          </div>

          {/* Mock Interview Mode Pane */}
          <div
            className={cn(
              "min-h-0 min-w-0",
              !(stageView === "interview" || (stageView === "split" && splitTool === "interview")) &&
                "hidden",
              stageView === "interview" && "flex-1",
              stageView === "split" &&
                splitTool === "interview" &&
                "flex-1 border-b border-white/10 md:border-b-0 md:border-r"
            )}
          >
            <MockInterviewPanel
              sessionId={room.session_id}
              currentUserId={userId}
              participants={room.participants}
            />
          </div>

          {/* Video Stage Pane (kept mounted when hidden so live audio/video call continues uninterrupted) */}
          <div
            className={cn(
              "relative min-h-0 min-w-0",
              (stageView === "whiteboard" ||
                stageView === "code" ||
                stageView === "tasks" ||
                stageView === "interview") &&
                "hidden",
              stageView === "video" && "flex-1",
              stageView === "split" && "h-64 shrink-0 md:h-auto md:w-[300px] xl:w-[340px]"
            )}
          >
            {room.provider === "daily" && embedSrc ? (
              <iframe
                src={embedSrc}
                title={`PeerLoop Session Room — ${room.title}`}
                allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; speaker-selection"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <WebRTCRoomStage
                sessionId={room.session_id}
                displayName={room.display_name}
                iceServers={room.ice_servers}
                isHost={room.is_host}
                peerFocusMap={peerFocusMap}
                onLeave={() => navigate(`/sessions/${room.session_id}`)}
              />
            )}
          </div>

          {/* Floating Focus pill when in Theater Mode + Focus Mode */}
          {theaterMode && focusMode && (
            <div className="pointer-events-none absolute right-6 top-16 z-20 flex items-center gap-3 rounded-2xl border border-white/15 bg-black/70 px-3.5 py-2 backdrop-blur-md">
              <FocusRing percentage={focusPercentage} />
              <div className="text-xs">
                <p className="font-semibold text-white">Focus Active</p>
                <p className="text-[11px] text-slate-300">
                  {targetRemaining !== null
                    ? `${formatDuration(targetRemaining)} left`
                    : `${formatDuration(focusedSec)} focused`}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Focus Mode HUD + Live Notes + Participants Sidebar */}
        {!theaterMode && (
          <aside className="flex min-h-0 flex-col border-l border-white/10 bg-[#121620] lg:col-span-3">
            {/* Focus Mode Card */}
            {focusMode && (
              <div className="shrink-0 space-y-3 border-b border-white/10 bg-gradient-to-br from-indigo-950/60 to-violet-950/40 p-4">
                <div className="flex items-center gap-3">
                  <FocusRing percentage={focusPercentage} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white">
                      {focusPaused ? "On Break" : "Studying Focused"}
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {formatDuration(focusedSec)} focused • {distractions} switch
                      {distractions === 1 ? "" : "es"}
                    </p>
                    {targetRemaining !== null && (
                      <p className="mt-0.5 text-[11px] font-semibold text-indigo-300">
                        {formatDuration(targetRemaining)} left in {focusPreset}m block
                      </p>
                    )}
                  </div>
                </div>

                {/* Presets */}
                <div className="flex items-center gap-1.5">
                  {([25, 50, "open"] as FocusPreset[]).map((p) => (
                    <button
                      key={String(p)}
                      type="button"
                      onClick={() => setFocusPreset(p)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer",
                        focusPreset === p
                          ? "bg-indigo-600 text-white"
                          : "bg-white/10 text-slate-300 hover:bg-white/15"
                      )}
                    >
                      {p === "open" ? "Open" : `${p}m`}
                    </button>
                  ))}
                  <div className="ml-auto flex gap-1">
                    <button
                      type="button"
                      onClick={() => setFocusPaused((p) => !p)}
                      title={focusPaused ? "Resume focus" : "Pause for break"}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
                    >
                      {focusPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={resetFocusStats}
                      title="Reset focus stats"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <p className="text-[10px] leading-snug text-slate-400">
                  Based on active tab visibility & breaks — never webcam tracking.
                </p>
              </div>
            )}

            {/* Tabbed Shared Notes & Live Room Chat */}
            <div className="flex min-h-0 flex-1 flex-col border-b border-white/10 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-white/5 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setSideTab("notes")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer",
                      sideTab === "notes"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-300 hover:text-white"
                    )}
                  >
                    <NotebookPen className="h-3 w-3" />
                    Notes
                  </button>
                  <button
                    type="button"
                    onClick={() => setSideTab("chat")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors cursor-pointer",
                      sideTab === "chat"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-300 hover:text-white"
                    )}
                  >
                    <MessageSquare className="h-3 w-3" />
                    Chat
                    {unreadChat > 0 && sideTab !== "chat" && (
                      <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-black">
                        {unreadChat}
                      </span>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium",
                      notesSynced
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/10 text-slate-300"
                    )}
                  >
                    {notesSynced ? "Live" : "Local"}
                  </span>
                  {sideTab === "notes" && (
                    <button
                      type="button"
                      onClick={handleDownloadNotes}
                      title="Download notes"
                      className="rounded-md p-1 text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {sideTab === "notes" ? (
                <textarea
                  value={notes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  placeholder="Jot down code snippets, links, takeaways, or action items together..."
                  className="min-h-[140px] flex-1 resize-none rounded-xl border border-white/10 bg-[#0b0d13] p-3 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                    {chatMessages.length === 0 ? (
                      <p className="py-10 text-center text-[11px] text-slate-400">
                        Share quick links or questions with everyone in this room.
                      </p>
                    ) : (
                      chatMessages.map((m) => {
                        const mine = m.senderId === userId;
                        return (
                          <div
                            key={m.id}
                            className={cn("flex flex-col", mine ? "items-end" : "items-start")}
                          >
                            <span className="mb-0.5 text-[10px] text-slate-400">
                              {mine ? "You" : m.senderName}
                            </span>
                            <div
                              className={cn(
                                "max-w-[90%] rounded-xl px-3 py-1.5 text-xs",
                                mine ? "bg-indigo-600 text-white" : "bg-white/10 text-slate-100"
                              )}
                            >
                              {m.text}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>
                  <form onSubmit={handleSendRoomChat} className="mt-2 flex gap-1.5">
                    <input
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder="Message room..."
                      maxLength={500}
                      className="h-9 flex-1 rounded-lg border border-white/10 bg-[#0b0d13] px-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      disabled={!chatDraft.trim()}
                      className="h-9 w-9 shrink-0"
                      aria-label="Send room message"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                </div>
              )}
            </div>

            {/* Participants */}
            <div className="shrink-0 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Users className="h-4 w-4 text-violet-400" />
                  Participants ({room.participants.length})
                </div>
                {room.is_host && room.status !== "completed" && (
                  <button
                    type="button"
                    onClick={() => setInviteOpen(true)}
                    className="text-[11px] font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                  >
                    + Invite
                  </button>
                )}
              </div>
              <ul className="max-h-36 space-y-2 overflow-y-auto">
                {room.participants.map((p) => {
                  const pct = p.user_id === userId ? (focusMode ? focusPercentage : undefined) : peerFocusMap[p.user_id];
                  return (
                    <li key={p.user_id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/25 text-[10px] font-bold text-indigo-200">
                          {getInitials(p.full_name)}
                        </div>
                        <span className="truncate text-slate-200">{p.full_name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {typeof pct === "number" && (
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                              pct >= 85
                                ? "bg-emerald-500/20 text-emerald-300"
                                : pct >= 65
                                  ? "bg-indigo-500/20 text-indigo-200"
                                  : "bg-amber-500/20 text-amber-300"
                            )}
                          >
                            {pct}%
                          </span>
                        )}
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] capitalize text-slate-300">
                          {p.role}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        )}
      </div>

      <InviteMembersModal
        open={inviteOpen}
        sessionId={room.session_id}
        sessionTitle={room.title}
        existingParticipantIds={room.participants.map((p) => p.user_id)}
        onClose={() => setInviteOpen(false)}
        onInvited={() => {
          queryClient.invalidateQueries({ queryKey: ["session-room", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["session-detail", sessionId] });
          channelRef.current?.send({
            type: "broadcast",
            event: "members_updated",
            payload: {},
          });
        }}
      />
    </div>
  );
}
