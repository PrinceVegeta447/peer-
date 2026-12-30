import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { cn, getInitials } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

interface WebRTCRoomStageProps {
  sessionId: string;
  displayName: string;
  iceServers: RTCIceServer[];
  isHost: boolean;
  onLeave: () => void;
}

type CallState = "initializing" | "waiting" | "connecting" | "connected" | "error";

export function WebRTCRoomStage({
  sessionId,
  displayName,
  iceServers,
  isHost,
  onLeave,
}: WebRTCRoomStageProps) {
  const userId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  const [callState, setCallState] = useState<CallState>("initializing");
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteName, setRemoteName] = useState<string>("Learning Partner");
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const cleanupPeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingCandidatesRef.current = [];
    setHasRemoteStream(false);
  }, []);

  const ensurePeerConnection = useCallback(() => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection({
      iceServers:
        iceServers.length > 0
          ? iceServers
          : [
              { urls: "stun:stun.l.google.com:19302" },
              { urls: "stun:stun1.l.google.com:19302" },
            ],
    });

    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        channelRef.current?.send({
          type: "broadcast",
          event: "webrtc_ice",
          payload: { from: userId, candidate: event.candidate.toJSON() },
        });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteVideoRef.current && remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
        setHasRemoteStream(true);
        setCallState("connected");
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") {
        setCallState("connected");
      } else if (state === "connecting") {
        setCallState("connecting");
      } else if (state === "disconnected" || state === "failed") {
        setCallState("waiting");
        setHasRemoteStream(false);
      }
    };

    pcRef.current = pc;
    return pc;
  }, [iceServers, userId]);

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    while (pendingCandidatesRef.current.length > 0) {
      const cand = pendingCandidatesRef.current.shift();
      if (cand) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore stale candidate errors during renegotiation
        }
      }
    }
  }, []);

  const createAndSendOffer = useCallback(async () => {
    const pc = ensurePeerConnection();
    setCallState("connecting");
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    channelRef.current?.send({
      type: "broadcast",
      event: "webrtc_offer",
      payload: { from: userId, name: displayName, sdp: pc.localDescription },
    });
  }, [displayName, ensurePeerConnection, userId]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      // Acquire local camera/mic gracefully (fallback to audio-only or receive-only)
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        setMediaNotice(null);
      } catch {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          if (cancelled) {
            audioOnly.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = audioOnly;
          setCamEnabled(false);
          setMediaNotice("Camera unavailable — joined in audio-only mode.");
        } catch {
          setMicEnabled(false);
          setCamEnabled(false);
          setMediaNotice("Camera/mic permission blocked — you can still listen and share your screen.");
        }
      }

      if (!supabase) {
        setCallState("error");
        setMediaNotice("Supabase Realtime is required for peer-to-peer call signaling.");
        return;
      }

      const channel = supabase.channel(`webrtc-room:${sessionId}`, {
        config: { broadcast: { self: false } },
      });

      channel
        .on("broadcast", { event: "peer_joined" }, async ({ payload }) => {
          if (cancelled || payload?.from === userId) return;
          if (payload?.name) setRemoteName(String(payload.name));
          // Deterministic offerer: avoid offer glare when both join simultaneously
          const shouldOffer = isHost || String(userId) > String(payload?.from || "");
          if (shouldOffer) {
            cleanupPeerConnection();
            await createAndSendOffer();
          } else {
            // Ping back so the designated offerer knows we're already here
            channel.send({
              type: "broadcast",
              event: "peer_ready",
              payload: { from: userId, name: displayName },
            });
          }
        })
        .on("broadcast", { event: "peer_ready" }, async ({ payload }) => {
          if (cancelled || payload?.from === userId) return;
          if (payload?.name) setRemoteName(String(payload.name));
          const shouldOffer = isHost || String(userId) > String(payload?.from || "");
          if (shouldOffer) {
            cleanupPeerConnection();
            await createAndSendOffer();
          }
        })
        .on("broadcast", { event: "webrtc_offer" }, async ({ payload }) => {
          if (cancelled || payload?.from === userId || !payload?.sdp) return;
          if (payload?.name) setRemoteName(String(payload.name));
          cleanupPeerConnection();
          const pc = ensurePeerConnection();
          setCallState("connecting");
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          await flushPendingCandidates(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          channel.send({
            type: "broadcast",
            event: "webrtc_answer",
            payload: { from: userId, name: displayName, sdp: pc.localDescription },
          });
        })
        .on("broadcast", { event: "webrtc_answer" }, async ({ payload }) => {
          if (cancelled || payload?.from === userId || !payload?.sdp) return;
          if (payload?.name) setRemoteName(String(payload.name));
          const pc = pcRef.current;
          if (!pc || pc.signalingState === "stable") return;
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          await flushPendingCandidates(pc);
        })
        .on("broadcast", { event: "webrtc_ice" }, async ({ payload }) => {
          if (cancelled || payload?.from === userId || !payload?.candidate) return;
          const pc = pcRef.current;
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } catch {
              // Ignore late candidate
            }
          } else {
            pendingCandidatesRef.current.push(payload.candidate);
          }
        })
        .on("broadcast", { event: "peer_left" }, ({ payload }) => {
          if (payload?.from === userId) return;
          cleanupPeerConnection();
          setCallState("waiting");
          toast.info("Your learning partner left the call.");
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && !cancelled) {
            setCallState("waiting");
            channel.send({
              type: "broadcast",
              event: "peer_joined",
              payload: { from: userId, name: displayName },
            });
          }
        });

      channelRef.current = channel;
    }

    init();

    return () => {
      cancelled = true;
      channelRef.current?.send({
        type: "broadcast",
        event: "peer_left",
        payload: { from: userId },
      });
      if (channelRef.current && supabase) {
        supabase.removeChannel(channelRef.current);
      }
      channelRef.current = null;
      cleanupPeerConnection();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };
  }, [
    sessionId,
    userId,
    displayName,
    isHost,
    ensurePeerConnection,
    cleanupPeerConnection,
    createAndSendOffer,
    flushPendingCandidates,
  ]);

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks() ?? [];
    if (tracks.length === 0) {
      toast.error("No microphone detected.");
      return;
    }
    const next = !micEnabled;
    tracks.forEach((t) => (t.enabled = next));
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const tracks = localStreamRef.current?.getVideoTracks() ?? [];
    if (tracks.length === 0) {
      toast.error("No camera detected.");
      return;
    }
    const next = !camEnabled;
    tracks.forEach((t) => (t.enabled = next));
    setCamEnabled(next);
  };

  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setIsScreenSharing(false);

    const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
    const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
    if (sender && camTrack) {
      await sender.replaceTrack(camTrack);
    }
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, []);

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;
      setIsScreenSharing(true);

      const pc = ensurePeerConnection();
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(screenTrack);
      } else {
        pc.addTrack(screenTrack, displayStream);
        await createAndSendOffer();
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = displayStream;
      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch {
      toast.info("Screen sharing cancelled.");
    }
  };

  const handleReconnect = () => {
    cleanupPeerConnection();
    setCallState("waiting");
    channelRef.current?.send({
      type: "broadcast",
      event: "peer_joined",
      payload: { from: userId, name: displayName },
    });
    toast.info("Sent reconnect signal to your partner.");
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#07090f]">
      {/* Remote video canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={cn(
            "h-full w-full rounded-2xl bg-[#0e121b] object-contain transition-opacity",
            hasRemoteStream ? "opacity-100" : "opacity-0"
          )}
        />

        {!hasRemoteStream && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600/30 to-violet-600/30 ring-2 ring-indigo-500/40">
              <span className="text-2xl font-bold text-indigo-200">
                {getInitials(remoteName)}
              </span>
              {callState === "waiting" && (
                <span className="absolute inset-0 animate-ping rounded-full border border-indigo-400/35" />
              )}
            </div>
            <h2 className="mt-5 text-lg font-semibold text-white">
              {callState === "connected"
                ? "Connected"
                : callState === "connecting"
                  ? `Connecting to ${remoteName}…`
                  : callState === "initializing"
                    ? "Starting camera & audio…"
                    : callState === "error"
                      ? "Signaling unavailable"
                      : "Waiting for your learning partner to join…"}
            </h2>
            <p className="mt-1.5 max-w-md text-xs text-slate-400">
              Native PeerLoop WebRTC room — encrypted peer-to-peer video, audio, and screen share.
              No external apps or logins required.
            </p>
            {mediaNotice && (
              <p className="mt-3 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-300">
                {mediaNotice}
              </p>
            )}
          </div>
        )}

        {/* Top-left live status pill */}
        <div className="absolute left-6 top-6 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md">
          <Wifi
            className={cn(
              "h-3.5 w-3.5",
              callState === "connected"
                ? "text-emerald-400"
                : callState === "connecting"
                  ? "text-amber-400"
                  : "text-slate-400"
            )}
          />
          {callState === "connected"
            ? `P2P Connected • ${remoteName}`
            : callState === "connecting"
              ? "Connecting…"
              : "Peer-to-Peer Ready"}
        </div>

        {/* Local Picture-in-Picture preview */}
        <div className="absolute bottom-20 right-6 h-32 w-48 overflow-hidden rounded-xl border border-white/15 bg-[#121620] shadow-xl sm:h-36 sm:w-56">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={cn(
              "h-full w-full object-cover",
              !isScreenSharing && "scale-x-[-1]",
              !camEnabled && !isScreenSharing && "hidden"
            )}
          />
          {!camEnabled && !isScreenSharing && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-200">
                {getInitials(displayName)}
              </div>
              <span className="text-[10px]">Camera off</span>
            </div>
          )}
          <span className="absolute bottom-1.5 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {isScreenSharing ? "Your screen" : `You (${micEnabled ? "mic on" : "muted"})`}
          </span>
        </div>
      </div>

      {/* Bottom studio controls */}
      <div className="flex h-16 shrink-0 items-center justify-center gap-2.5 border-t border-white/10 bg-[#121620] px-4">
        <Button
          type="button"
          variant={micEnabled ? "secondary" : "destructive"}
          size="icon"
          onClick={toggleMic}
          title={micEnabled ? "Mute microphone" : "Unmute microphone"}
          className={cn(
            "h-11 w-11 rounded-full",
            micEnabled && "border-white/10 bg-white/10 text-white hover:bg-white/20"
          )}
        >
          {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </Button>

        <Button
          type="button"
          variant={camEnabled ? "secondary" : "destructive"}
          size="icon"
          onClick={toggleCam}
          title={camEnabled ? "Turn camera off" : "Turn camera on"}
          className={cn(
            "h-11 w-11 rounded-full",
            camEnabled && "border-white/10 bg-white/10 text-white hover:bg-white/20"
          )}
        >
          {camEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
        </Button>

        <Button
          type="button"
          variant={isScreenSharing ? "primary" : "secondary"}
          size="icon"
          onClick={toggleScreenShare}
          title={isScreenSharing ? "Stop sharing screen" : "Share screen"}
          className={cn(
            "h-11 w-11 rounded-full",
            !isScreenSharing && "border-white/10 bg-white/10 text-white hover:bg-white/20"
          )}
        >
          <MonitorUp className="h-4 w-4" />
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={handleReconnect}
          title="Reconnect call"
          className="h-11 w-11 rounded-full border-white/10 bg-white/10 text-white hover:bg-white/20"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>

        <Button
          type="button"
          variant="destructive"
          onClick={onLeave}
          className="ml-2 h-11 rounded-full px-5"
        >
          <PhoneOff className="h-4 w-4" />
          <span className="hidden sm:inline">Leave</span>
        </Button>
      </div>
    </div>
  );
}
