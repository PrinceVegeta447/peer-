import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  NotebookPen,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";

import { WebRTCRoomStage } from "@/components/sessions/WebRTCRoomStage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { supabase } from "@/lib/supabase";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";

function formatDuration(seconds: number): string {
  const abs = Math.max(0, Math.floor(seconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function SessionRoomPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [theaterMode, setTheaterMode] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesSynced, setNotesSynced] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [completing, setCompleting] = useState(false);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const broadcastTimerRef = useRef<number | null>(null);

  const storageKey = sessionId ? `peerloop-room-notes-${sessionId}` : "";

  const roomQuery = useQuery({
    queryKey: ["session-room", sessionId],
    queryFn: () => api.getSessionRoom(sessionId!),
    enabled: Boolean(sessionId),
    retry: false,
  });

  // Restore saved local notes immediately
  useEffect(() => {
    if (!storageKey) return;
    const saved = localStorage.getItem(storageKey);
    if (saved) setNotes(saved);
  }, [storageKey]);

  // Live session timer
  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Real-time shared scratchpad sync via Supabase Realtime Broadcast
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
      .subscribe((status) => {
        setNotesSynced(status === "SUBSCRIBED");
      });

    channelRef.current = channel;
    return () => {
      setNotesSynced(false);
      supabase?.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, roomQuery.data, storageKey]);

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
    <div className="flex h-screen flex-col overflow-hidden bg-[#0b0d13] text-slate-100">
      {/* Studio Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#121620] px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={`/sessions/${room.session_id}`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit Room</span>
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-white">{room.title}</h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>{room.topic}</span>
              <span>•</span>
              <span className="capitalize">
                {room.provider === "webrtc" ? "Native PeerLoop Video" : "Daily Private Room"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Badge className="bg-indigo-500/20 text-indigo-200">
            <Clock className="h-3 w-3" />
            {formatDuration(elapsedSec)}
          </Badge>

          {room.external_meeting_link && (
            <a
              href={room.external_meeting_link}
              target="_blank"
              rel="noreferrer"
              className="hidden h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 md:inline-flex"
            >
              External Link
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
            title={theaterMode ? "Show notes panel" : "Theater mode"}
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
        {/* Native PeerLoop WebRTC Stage (default) or Daily.co Managed Room */}
        <div className={cn("relative min-h-[420px] bg-black", !theaterMode && "lg:col-span-9")}>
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
              onLeave={() => navigate(`/sessions/${room.session_id}`)}
            />
          )}
        </div>

        {/* Live Notes & Participants Sidebar */}
        {!theaterMode && (
          <aside className="flex min-h-0 flex-col border-l border-white/10 bg-[#121620] lg:col-span-3">
            {/* Shared Notes */}
            <div className="flex min-h-0 flex-1 flex-col border-b border-white/10 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <NotebookPen className="h-4 w-4 text-indigo-400" />
                  Shared Session Notes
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
                    {notesSynced ? "Live sync" : "Local"}
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadNotes}
                    title="Download notes"
                    className="rounded-md p-1 text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                value={notes}
                onChange={(e) => handleNotesChange(e.target.value)}
                placeholder="Jot down code snippets, links, takeaways, or action items together..."
                className="min-h-[160px] flex-1 resize-none rounded-xl border border-white/10 bg-[#0b0d13] p-3 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Participants */}
            <div className="shrink-0 p-4">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                <Users className="h-4 w-4 text-violet-400" />
                Participants ({room.participants.length})
              </div>
              <ul className="max-h-36 space-y-2 overflow-y-auto">
                {room.participants.map((p) => (
                  <li key={p.user_id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/25 text-[10px] font-bold text-indigo-200">
                        {getInitials(p.full_name)}
                      </div>
                      <span className="truncate text-slate-200">{p.full_name}</span>
                    </div>
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] capitalize text-slate-300">
                      {p.role}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
