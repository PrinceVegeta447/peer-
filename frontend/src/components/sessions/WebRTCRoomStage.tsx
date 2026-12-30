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

interface RemotePeer {
  id: string;
  name: string;
  stream: MediaStream;
  state: RTCPeerConnectionState;
}

interface WebRTCRoomStageProps {
  sessionId: string;
  displayName: string;
  iceServers: RTCIceServer[];
  isHost: boolean;
  peerFocusMap?: Record<string, number>;
  onLeave: () => void;
}

function RemoteVideoTile({
  peer,
  focusPct,
}: {
  peer: RemotePeer;
  focusPct?: number;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && peer.stream) {
      videoRef.current.srcObject = peer.stream;
    }
  }, [peer.stream]);

  return (
    <div className="relative h-full min-h-[200px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0e121b]">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="h-full w-full object-contain"
      />
      <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-2 rounded-full bg-black/65 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
        <span>{peer.name}</span>
        {typeof focusPct === "number" && (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
              focusPct >= 85
                ? "bg-emerald-500/25 text-emerald-300"
                : focusPct >= 65
                  ? "bg-indigo-500/25 text-indigo-200"
                  : "bg-amber-500/25 text-amber-300"
            )}
          >
            {focusPct}% Focus
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Multi-peer PeerLoop WebRTC mesh room (signaled over Supabase Realtime Broadcast).
 * Best for 2–6 participants; set DAILY_API_KEY in backend/.env for larger SFU group calls.
 */
export function WebRTCRoomStage({
  sessionId,
  displayName,
  iceServers,
  peerFocusMap = {},
  onLeave,
}: WebRTCRoomStageProps) {
  const userId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const peerNamesRef = useRef<Map<string, string>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);

  const [remotePeers, setRemotePeers] = useState<RemotePeer[]>([]);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [signalingReady, setSignalingReady] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const removePeer = useCallback((peerId: string) => {
    const pc = pcsRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      pcsRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
    setRemotePeers((prev) => prev.filter((p) => p.id !== peerId));
  }, []);

  const createPeerConnection = useCallback(
    (peerId: string, peerName?: string) => {
      if (peerName) peerNamesRef.current.set(peerId, peerName);
      const existing = pcsRef.current.get(peerId);
      if (existing) {
        existing.close();
        pcsRef.current.delete(peerId);
      }

      const pc = new RTCPeerConnection({
        iceServers:
          iceServers.length > 0
            ? iceServers
            : [
                { urls: "stun:stun.l.google.com:19302" },
                { urls: "stun:stun1.l.google.com:19302" },
              ],
      });

      const activeVideoTrack = screenStreamRef.current?.getVideoTracks()[0];
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          if (track.kind === "video" && activeVideoTrack) {
            pc.addTrack(activeVideoTrack, screenStreamRef.current!);
          } else {
            pc.addTrack(track, stream);
          }
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          channelRef.current?.send({
            type: "broadcast",
            event: "webrtc_ice",
            payload: { from: userId, to: peerId, candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) return;
        const name = peerNamesRef.current.get(peerId) || "Learning Partner";
        setRemotePeers((prev) => {
          const exists = prev.find((p) => p.id === peerId);
          if (exists) {
            return prev.map((p) =>
              p.id === peerId ? { ...p, name, stream: remoteStream, state: pc.connectionState } : p
            );
          }
          return [...prev, { id: peerId, name, stream: remoteStream, state: pc.connectionState }];
        });
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "failed" || state === "closed") {
          removePeer(peerId);
        } else {
          setRemotePeers((prev) =>
            prev.map((p) => (p.id === peerId ? { ...p, state } : p))
          );
        }
      };

      pcsRef.current.set(peerId, pc);
      return pc;
    },
    [iceServers, removePeer, userId]
  );

  const flushIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(peerId) ?? [];
    while (queue.length > 0) {
      const cand = queue.shift();
      if (cand) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore stale candidate
        }
      }
    }
    pendingIceRef.current.set(peerId, []);
  }, []);

  const sendOfferTo = useCallback(
    async (peerId: string, peerName?: string) => {
      const pc = createPeerConnection(peerId, peerName);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      channelRef.current?.send({
        type: "broadcast",
        event: "webrtc_offer",
        payload: { from: userId, to: peerId, name: displayName, sdp: pc.localDescription },
      });
    },
    [createPeerConnection, displayName, userId]
  );

  useEffect(() => {
    let cancelled = false;

    async function init() {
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

      if (!supabase || !userId) {
        setMediaNotice("Supabase Realtime is required for peer-to-peer call signaling.");
        return;
      }

      const channel = supabase.channel(`webrtc-mesh:${sessionId}`, {
        config: { broadcast: { self: false } },
      });

      channel
        .on("broadcast", { event: "peer_joined" }, async ({ payload }) => {
          const peerId = String(payload?.from || "");
          if (cancelled || !peerId || peerId === userId) return;
          const peerName = payload?.name ? String(payload.name) : "Learning Partner";
          peerNamesRef.current.set(peerId, peerName);

          // Deterministic tie-break prevents glare even with 3+ simultaneous joins
          if (String(userId) > peerId) {
            await sendOfferTo(peerId, peerName);
          } else {
            channel.send({
              type: "broadcast",
              event: "peer_ready",
              payload: { from: userId, to: peerId, name: displayName },
            });
          }
        })
        .on("broadcast", { event: "peer_ready" }, async ({ payload }) => {
          const peerId = String(payload?.from || "");
          const target = String(payload?.to || "");
          if (cancelled || !peerId || peerId === userId || (target && target !== userId)) return;
          const peerName = payload?.name ? String(payload.name) : "Learning Partner";
          if (String(userId) > peerId) {
            await sendOfferTo(peerId, peerName);
          }
        })
        .on("broadcast", { event: "webrtc_offer" }, async ({ payload }) => {
          const peerId = String(payload?.from || "");
          const target = String(payload?.to || "");
          if (cancelled || !peerId || peerId === userId || target !== userId || !payload?.sdp) return;
          const peerName = payload?.name ? String(payload.name) : "Learning Partner";

          const pc = createPeerConnection(peerId, peerName);
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          await flushIce(peerId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          channel.send({
            type: "broadcast",
            event: "webrtc_answer",
            payload: { from: userId, to: peerId, name: displayName, sdp: pc.localDescription },
          });
        })
        .on("broadcast", { event: "webrtc_answer" }, async ({ payload }) => {
          const peerId = String(payload?.from || "");
          const target = String(payload?.to || "");
          if (cancelled || !peerId || target !== userId || !payload?.sdp) return;
          const pc = pcsRef.current.get(peerId);
          if (!pc || pc.signalingState === "stable") return;
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          await flushIce(peerId, pc);
        })
        .on("broadcast", { event: "webrtc_ice" }, async ({ payload }) => {
          const peerId = String(payload?.from || "");
          const target = String(payload?.to || "");
          if (cancelled || !peerId || target !== userId || !payload?.candidate) return;
          const pc = pcsRef.current.get(peerId);
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } catch {
              // Ignore late candidate
            }
          } else {
            const list = pendingIceRef.current.get(peerId) ?? [];
            list.push(payload.candidate);
            pendingIceRef.current.set(peerId, list);
          }
        })
        .on("broadcast", { event: "peer_left" }, ({ payload }) => {
          const peerId = String(payload?.from || "");
          if (!peerId || peerId === userId) return;
          removePeer(peerId);
          toast.info(`${peerNamesRef.current.get(peerId) || "A member"} left the room.`);
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && !cancelled) {
            setSignalingReady(true);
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
      Array.from(pcsRef.current.keys()).forEach((id) => removePeer(id));
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };
  }, [sessionId, userId, displayName, createPeerConnection, flushIce, removePeer, sendOfferTo]);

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
    for (const pc of pcsRef.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack);
      }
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

      for (const [peerId, pc] of pcsRef.current.entries()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, displayStream);
          await sendOfferTo(peerId);
        }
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
    Array.from(pcsRef.current.keys()).forEach((id) => removePeer(id));
    channelRef.current?.send({
      type: "broadcast",
      event: "peer_joined",
      payload: { from: userId, name: displayName },
    });
    toast.info("Sent reconnect signal to room members.");
  };

  const gridClass =
    remotePeers.length <= 1
      ? "grid-cols-1"
      : remotePeers.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2";

  return (
    <div className="relative flex h-full w-full flex-col bg-[#07090f]">
      {/* Multi-peer video grid */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        {remotePeers.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600/30 to-violet-600/30 ring-2 ring-indigo-500/40">
              <span className="text-2xl font-bold text-indigo-200">{getInitials(displayName)}</span>
              {signalingReady && (
                <span className="absolute inset-0 animate-ping rounded-full border border-indigo-400/35" />
              )}
            </div>
            <h2 className="mt-5 text-lg font-semibold text-white">
              {signalingReady
                ? "Waiting for members to join…"
                : "Starting camera & signaling…"}
            </h2>
            <p className="mt-1.5 max-w-md text-xs text-slate-400">
              Native PeerLoop WebRTC mesh room — supports multiple learners with live video,
              audio, screen sharing, and real-time focus sync.
            </p>
            {mediaNotice && (
              <p className="mt-3 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-300">
                {mediaNotice}
              </p>
            )}
          </div>
        ) : (
          <div className={cn("grid h-full w-full gap-3", gridClass)}>
            {remotePeers.map((peer) => (
              <RemoteVideoTile
                key={peer.id}
                peer={peer}
                focusPct={peerFocusMap[peer.id]}
              />
            ))}
          </div>
        )}

        {/* Top-left live status pill */}
        <div className="absolute left-6 top-6 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md">
          <Wifi
            className={cn(
              "h-3.5 w-3.5",
              remotePeers.length > 0 ? "text-emerald-400" : signalingReady ? "text-indigo-400" : "text-slate-400"
            )}
          />
          {remotePeers.length > 0
            ? `P2P Connected • ${remotePeers.length + 1} in room`
            : "Peer-to-Peer Mesh Ready"}
        </div>

        {/* Local Picture-in-Picture preview */}
        <div className="absolute bottom-20 right-6 h-28 w-40 overflow-hidden rounded-xl border border-white/15 bg-[#121620] shadow-xl sm:h-36 sm:w-52">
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
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-200">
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

      {/* Studio Controls */}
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
          title="Reconnect peers"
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
