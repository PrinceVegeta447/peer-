import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Highlighter,
  Minus,
  Moon,
  Pen,
  Square,
  Sun,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

type Tool = "pen" | "highlighter" | "eraser" | "line" | "arrow" | "rect" | "circle";

interface NormPoint {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
}

interface BoardStroke {
  id: string;
  authorId: string;
  tool: Tool;
  color: string;
  width: number; // relative stroke width (e.g. 2..14)
  points: NormPoint[];
}

interface CollaborativeWhiteboardProps {
  sessionId: string;
}

const COLORS = [
  { label: "Ink", hex: "#e2e8f0", lightHex: "#0f172a" },
  { label: "Indigo", hex: "#818cf8", lightHex: "#4f46e5" },
  { label: "Violet", hex: "#a78bfa", lightHex: "#7c3aed" },
  { label: "Cyan", hex: "#22d3ee", lightHex: "#0891b2" },
  { label: "Emerald", hex: "#34d399", lightHex: "#059669" },
  { label: "Amber", hex: "#fbbf24", lightHex: "#d97706" },
  { label: "Rose", hex: "#fb7185", lightHex: "#e11d48" },
] as const;

const SIZES = [
  { label: "S", width: 2.5 },
  { label: "M", width: 5 },
  { label: "L", width: 9 },
] as const;

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: BoardStroke,
  w: number,
  h: number,
  bgColor: string
) {
  if (stroke.points.length === 0) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const scale = Math.max(0.75, Math.min(w, h) / 600);
  if (stroke.tool === "eraser") {
    ctx.strokeStyle = bgColor;
    ctx.lineWidth = stroke.width * 3.8 * scale;
    ctx.globalAlpha = 1;
  } else if (stroke.tool === "highlighter") {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width * 3.2 * scale;
    ctx.globalAlpha = 0.34;
  } else {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width * scale;
    ctx.globalAlpha = 1;
  }

  const pts = stroke.points;
  const p0 = { x: pts[0].x * w, y: pts[0].y * h };
  const pLast = { x: pts[pts.length - 1].x * w, y: pts[pts.length - 1].y * h };

  ctx.beginPath();

  if (stroke.tool === "pen" || stroke.tool === "highlighter" || stroke.tool === "eraser") {
    if (pts.length === 1) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.arc(p0.x, p0.y, Math.max(1.5, ctx.lineWidth / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < pts.length - 1; i++) {
      const curr = { x: pts[i].x * w, y: pts[i].y * h };
      const next = { x: pts[i + 1].x * w, y: pts[i + 1].y * h };
      ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
    }
    ctx.lineTo(pLast.x, pLast.y);
    ctx.stroke();
  } else if (stroke.tool === "line") {
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(pLast.x, pLast.y);
    ctx.stroke();
  } else if (stroke.tool === "arrow") {
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(pLast.x, pLast.y);
    ctx.stroke();
    const angle = Math.atan2(pLast.y - p0.y, pLast.x - p0.x);
    const headLen = Math.max(10, ctx.lineWidth * 3.4);
    ctx.beginPath();
    ctx.moveTo(pLast.x, pLast.y);
    ctx.lineTo(
      pLast.x - headLen * Math.cos(angle - Math.PI / 6),
      pLast.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(pLast.x, pLast.y);
    ctx.lineTo(
      pLast.x - headLen * Math.cos(angle + Math.PI / 6),
      pLast.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  } else if (stroke.tool === "rect") {
    ctx.strokeRect(p0.x, p0.y, pLast.x - p0.x, pLast.y - p0.y);
  } else if (stroke.tool === "circle") {
    const cx = (p0.x + pLast.x) / 2;
    const cy = (p0.y + pLast.y) / 2;
    const rx = Math.abs(pLast.x - p0.x) / 2;
    const ry = Math.abs(pLast.y - p0.y) / 2;
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function CollaborativeWhiteboard({ sessionId }: CollaborativeWhiteboardProps) {
  const userId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "local");
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const strokesRef = useRef<BoardStroke[]>([]);
  const activeStrokeRef = useRef<BoardStroke | null>(null);
  const remoteLiveRef = useRef<Map<string, BoardStroke>>(new Map());
  const lastBroadcastRef = useRef<number>(0);
  const cloudSaveTimerRef = useRef<number | null>(null);

  const [tool, setTool] = useState<Tool>("pen");
  const [colorIndex, setColorIndex] = useState(0);
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [darkBoard, setDarkBoard] = useState(true);
  const [synced, setSynced] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);

  const storageKey = `peerloop-whiteboard-${sessionId}`;
  const bgColor = darkBoard ? "#0f1420" : "#ffffff";
  const activeColor = darkBoard ? COLORS[colorIndex].hex : COLORS[colorIndex].lightHex;

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle teaching dot grid
    const gridGap = 28;
    ctx.fillStyle = darkBoard ? "rgba(148,163,184,0.14)" : "rgba(100,116,139,0.18)";
    for (let x = gridGap; x < w; x += gridGap) {
      for (let y = gridGap; y < h; y += gridGap) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    for (const s of strokesRef.current) {
      drawStroke(ctx, s, w, h, bgColor);
    }
    for (const live of remoteLiveRef.current.values()) {
      drawStroke(ctx, live, w, h, bgColor);
    }
    if (activeStrokeRef.current) {
      drawStroke(ctx, activeStrokeRef.current, w, h, bgColor);
    }
    ctx.restore();
  }, [bgColor, darkBoard]);

  const persist = useCallback(() => {
    const sliced = strokesRef.current.slice(-300);
    try {
      localStorage.setItem(storageKey, JSON.stringify(sliced));
    } catch {
      // Ignore quota errors
    }
    if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
    cloudSaveTimerRef.current = window.setTimeout(() => {
      api.saveSessionSnapshot(sessionId, "whiteboard", JSON.stringify(sliced)).catch(() => {});
    }, 2500);
  }, [storageKey, sessionId]);

  // Restore saved strokes (local cache + cloud snapshot)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          strokesRef.current = parsed;
          setStrokeCount(parsed.length);
        }
      }
    } catch {
      // Ignore corrupt local state
    }

    let active = true;
    api
      .getSessionSnapshots(sessionId)
      .then((snaps) => {
        if (!active) return;
        const snap = snaps.find((s) => s.kind === "whiteboard");
        if (!snap) return;
        const parsed = JSON.parse(snap.payload_json);
        if (Array.isArray(parsed) && parsed.length > strokesRef.current.length) {
          strokesRef.current = parsed;
          setStrokeCount(parsed.length);
          renderCanvas();
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storageKey, sessionId, renderCanvas]);

  // Keep canvas crisp with ResizeObserver + DPR
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      renderCanvas();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [renderCanvas]);

  useEffect(() => {
    renderCanvas();
  }, [darkBoard, renderCanvas]);

  // Real-time Supabase Broadcast sync
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel(`whiteboard:${sessionId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "wb_live" }, ({ payload }) => {
        const stroke = payload?.stroke as BoardStroke | undefined;
        if (!stroke?.id) return;
        remoteLiveRef.current.set(stroke.authorId, stroke);
        renderCanvas();
      })
      .on("broadcast", { event: "wb_stroke" }, ({ payload }) => {
        const stroke = payload?.stroke as BoardStroke | undefined;
        if (!stroke?.id) return;
        remoteLiveRef.current.delete(stroke.authorId);
        if (!strokesRef.current.some((s) => s.id === stroke.id)) {
          strokesRef.current = [...strokesRef.current, stroke];
          setStrokeCount(strokesRef.current.length);
          persist();
        }
        renderCanvas();
      })
      .on("broadcast", { event: "wb_undo" }, ({ payload }) => {
        const strokeId = String(payload?.strokeId || "");
        if (!strokeId) return;
        strokesRef.current = strokesRef.current.filter((s) => s.id !== strokeId);
        setStrokeCount(strokesRef.current.length);
        persist();
        renderCanvas();
      })
      .on("broadcast", { event: "wb_clear" }, () => {
        strokesRef.current = [];
        remoteLiveRef.current.clear();
        setStrokeCount(0);
        persist();
        renderCanvas();
        toast.info("Whiteboard cleared by a participant.");
      })
      .on("broadcast", { event: "wb_request_sync" }, () => {
        if (strokesRef.current.length > 0) {
          channel.send({
            type: "broadcast",
            event: "wb_full_sync",
            payload: { strokes: strokesRef.current.slice(-200) },
          });
        }
      })
      .on("broadcast", { event: "wb_full_sync" }, ({ payload }) => {
        const incoming = payload?.strokes as BoardStroke[] | undefined;
        if (!Array.isArray(incoming) || incoming.length === 0) return;
        const existingIds = new Set(strokesRef.current.map((s) => s.id));
        const merged = [...strokesRef.current];
        let added = 0;
        for (const s of incoming) {
          if (s?.id && !existingIds.has(s.id)) {
            merged.push(s);
            existingIds.add(s.id);
            added++;
          }
        }
        if (added > 0) {
          strokesRef.current = merged;
          setStrokeCount(merged.length);
          persist();
          renderCanvas();
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setSynced(true);
          channel.send({ type: "broadcast", event: "wb_request_sync", payload: {} });
        } else {
          setSynced(false);
        }
      });

    channelRef.current = channel;
    return () => {
      setSynced(false);
      supabase?.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, persist, renderCanvas]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormPoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    activeStrokeRef.current = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      authorId: userId,
      tool,
      color: activeColor,
      width: strokeWidth,
      points: [pt],
    };
    renderCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active) return;
    const pt = getNormPoint(e);
    if (active.tool === "pen" || active.tool === "highlighter" || active.tool === "eraser") {
      active.points.push(pt);
    } else {
      active.points = [active.points[0], pt];
    }
    renderCanvas();

    const now = performance.now();
    if (now - lastBroadcastRef.current > 45) {
      lastBroadcastRef.current = now;
      channelRef.current?.send({
        type: "broadcast",
        event: "wb_live",
        payload: { stroke: active },
      });
    }
  };

  const handlePointerUp = () => {
    const finished = activeStrokeRef.current;
    if (!finished) return;
    activeStrokeRef.current = null;

    strokesRef.current = [...strokesRef.current, finished];
    setStrokeCount(strokesRef.current.length);
    persist();
    renderCanvas();

    channelRef.current?.send({
      type: "broadcast",
      event: "wb_stroke",
      payload: { stroke: finished },
    });
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    // Remove last stroke drawn by current user first; fallback to last stroke overall
    let idx = -1;
    for (let i = strokesRef.current.length - 1; i >= 0; i--) {
      if (strokesRef.current[i].authorId === userId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) idx = strokesRef.current.length - 1;
    const [removed] = strokesRef.current.splice(idx, 1);
    setStrokeCount(strokesRef.current.length);
    persist();
    renderCanvas();
    if (removed) {
      channelRef.current?.send({
        type: "broadcast",
        event: "wb_undo",
        payload: { strokeId: removed.id },
      });
    }
  };

  const handleClear = () => {
    if (strokesRef.current.length === 0) return;
    if (!window.confirm("Clear the whiteboard for everyone in this room?")) return;
    strokesRef.current = [];
    remoteLiveRef.current.clear();
    setStrokeCount(0);
    persist();
    renderCanvas();
    channelRef.current?.send({ type: "broadcast", event: "wb_clear", payload: {} });
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `peerloop-whiteboard-${sessionId.slice(0, 8)}.png`;
    a.click();
    toast.success("Whiteboard exported as PNG!");
  };

  const tools: Array<{ id: Tool; label: string; icon: typeof Pen }> = [
    { id: "pen", label: "Pen", icon: Pen },
    { id: "highlighter", label: "Highlighter", icon: Highlighter },
    { id: "eraser", label: "Eraser", icon: Eraser },
    { id: "line", label: "Line", icon: Minus },
    { id: "arrow", label: "Arrow", icon: ArrowUpRight },
    { id: "rect", label: "Rectangle", icon: Square },
    { id: "circle", label: "Circle", icon: Circle },
  ];

  return (
    <div className="flex h-full w-full flex-col bg-[#07090f]">
      {/* Whiteboard Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#121620] px-3 py-2">
        {/* Drawing tools */}
        <div className="flex flex-wrap items-center gap-1">
          {tools.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              title={label}
              aria-label={label}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer",
                tool === id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}

          <span className="mx-1 h-5 w-px bg-white/10" />

          {/* Colors */}
          <div className="flex items-center gap-1">
            {COLORS.map((c, idx) => (
              <button
                key={c.label}
                type="button"
                onClick={() => setColorIndex(idx)}
                title={c.label}
                aria-label={`Color ${c.label}`}
                className={cn(
                  "h-5 w-5 rounded-full border-2 transition-transform cursor-pointer",
                  colorIndex === idx ? "scale-115 border-white" : "border-white/20 hover:scale-105"
                )}
                style={{ backgroundColor: darkBoard ? c.hex : c.lightHex }}
              />
            ))}
          </div>

          <span className="mx-1 h-5 w-px bg-white/10" />

          {/* Sizes */}
          <div className="flex items-center gap-0.5 rounded-lg bg-white/5 p-0.5">
            {SIZES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setStrokeWidth(s.width)}
                className={cn(
                  "h-6 w-6 rounded-md text-[10px] font-bold transition-colors cursor-pointer",
                  strokeWidth === s.width
                    ? "bg-white/20 text-white"
                    : "text-slate-400 hover:text-white"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "hidden rounded-full px-2 py-0.5 text-[10px] font-medium sm:inline-flex",
              synced ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-slate-300"
            )}
          >
            {synced ? "Live sync" : "Local"}
          </span>

          <button
            type="button"
            onClick={() => setDarkBoard((v) => !v)}
            title={darkBoard ? "Switch to white paper" : "Switch to blackboard"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            {darkBoard ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={strokeCount === 0}
            title="Undo"
            aria-label="Undo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            title="Export whiteboard PNG"
            aria-label="Export PNG"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={strokeCount === 0}
            title="Clear board for everyone"
            aria-label="Clear board"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/15 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-full touch-none cursor-crosshair"
        />

        {strokeCount === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p
              className={cn(
                "rounded-full border px-4 py-1.5 text-xs font-medium",
                darkBoard
                  ? "border-white/10 bg-black/30 text-slate-400"
                  : "border-slate-200 bg-white/80 text-slate-500"
              )}
            >
              Draw diagrams, math, or flowcharts — synced live with everyone in the room
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
