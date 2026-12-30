import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Download, ExternalLink, Moon, Sun, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { getInitials } from "@/lib/utils";
import type { PublicPortfolio } from "@/types/profile";

interface ShareCardModalProps {
  open: boolean;
  portfolio: PublicPortfolio | null;
  onClose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function renderCardToCanvas(
  canvas: HTMLCanvasElement,
  portfolio: PublicPortfolio,
  dark: boolean,
  shareUrl: string,
  avatarImg: HTMLImageElement | null
) {
  const W = 1200;
  const H = 630;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (dark) {
    bg.addColorStop(0, "#0b0f1d");
    bg.addColorStop(0.55, "#111632");
    bg.addColorStop(1, "#1e1640");
  } else {
    bg.addColorStop(0, "#f8fafc");
    bg.addColorStop(0.6, "#eef2ff");
    bg.addColorStop(1, "#f5f3ff");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Decorative glow blobs
  const glow1 = ctx.createRadialGradient(180, 100, 10, 180, 100, 380);
  glow1.addColorStop(0, dark ? "rgba(99, 102, 241, 0.28)" : "rgba(99, 102, 241, 0.16)");
  glow1.addColorStop(1, "rgba(99, 102, 241, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(1040, 520, 10, 1040, 520, 380);
  glow2.addColorStop(0, dark ? "rgba(139, 92, 246, 0.28)" : "rgba(139, 92, 246, 0.14)");
  glow2.addColorStop(1, "rgba(139, 92, 246, 0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 32);
  ctx.fillStyle = dark ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.78)";
  ctx.fill();
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.12)" : "rgba(99,102,241,0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const textPrimary = dark ? "#f8fafc" : "#0f172a";
  const textMuted = dark ? "#94a3b8" : "#475569";

  // PeerLoop Brand Mark (top-right)
  const bx = W - 235;
  const by = 78;
  drawRoundedRect(ctx, bx, by, 40, 40, 12);
  const logoGrad = ctx.createLinearGradient(bx, by, bx + 40, by + 40);
  logoGrad.addColorStop(0, "#4f46e5");
  logoGrad.addColorStop(1, "#7c3aed");
  ctx.fillStyle = logoGrad;
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(bx + 15, by + 20, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx + 25, by + 20, 7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = textPrimary;
  ctx.font = "700 26px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("PeerLoop", bx + 52, by + 29);

  // Avatar circle
  const ax = 132;
  const ay = 148;
  const ar = 54;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.closePath();
  if (avatarImg) {
    ctx.clip();
    ctx.drawImage(avatarImg, ax - ar, ay - ar, ar * 2, ar * 2);
  } else {
    const aGrad = ctx.createLinearGradient(ax - ar, ay - ar, ax + ar, ay + ar);
    aGrad.addColorStop(0, "#4f46e5");
    aGrad.addColorStop(1, "#7c3aed");
    ctx.fillStyle = aGrad;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 38px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getInitials(portfolio.full_name), ax, ay + 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(ax, ay, ar + 3, 0, Math.PI * 2);
  ctx.strokeStyle = dark ? "rgba(129,140,248,0.55)" : "rgba(79,70,229,0.35)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Name & subtitle
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = textPrimary;
  ctx.font = "800 44px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(truncateText(ctx, portfolio.full_name, 680), 214, 144);

  const subParts = [portfolio.college, portfolio.course_branch, portfolio.location].filter(Boolean);
  ctx.fillStyle = textMuted;
  ctx.font = "500 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(
    truncateText(
      ctx,
      subParts.length > 0 ? subParts.join("  •  ") : "Verified PeerLoop Learner",
      680
    ),
    214,
    182
  );

  // Verified stats tiles
  const stats = [
    { label: "XP EARNED", value: `${portfolio.total_xp}` },
    { label: "SESSIONS", value: `${portfolio.sessions_completed}` },
    { label: "HOURS", value: `${portfolio.total_learning_hours}h` },
    {
      label: "RATING",
      value: portfolio.review_count > 0 ? `${portfolio.avg_rating.toFixed(1)} ★` : "New",
    },
    { label: "STREAK", value: `${portfolio.current_streak_days}d` },
  ];

  const tileGap = 18;
  const startX = 78;
  const tileY = 248;
  const tileW = (W - startX * 2 - tileGap * (stats.length - 1)) / stats.length;
  const tileH = 104;

  stats.forEach((st, i) => {
    const tx = startX + i * (tileW + tileGap);
    drawRoundedRect(ctx, tx, tileY, tileW, tileH, 20);
    ctx.fillStyle = dark ? "rgba(255,255,255,0.05)" : "#ffffff";
    ctx.fill();
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.10)" : "rgba(15,23,42,0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = textMuted;
    ctx.font = "700 13px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(st.label, tx + 22, tileY + 34);

    ctx.fillStyle = i === 0 ? (dark ? "#a5b4fc" : "#4f46e5") : textPrimary;
    ctx.font = "800 34px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(st.value, tx + 22, tileY + 78);
  });

  // Helper to draw skill pills
  const drawSkillRow = (
    label: string,
    skills: string[],
    y: number,
    pillBg: string,
    pillBorder: string,
    pillText: string
  ) => {
    ctx.fillStyle = textMuted;
    ctx.font = "700 13px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(label, startX, y + 23);

    let px = startX + 150;
    const list = skills.length > 0 ? skills.slice(0, 5) : ["Updating soon"];
    ctx.font = "600 17px system-ui, -apple-system, 'Segoe UI', sans-serif";
    for (const name of list) {
      const tw = ctx.measureText(name).width;
      const pw = tw + 28;
      if (px + pw > W - 78) break;
      drawRoundedRect(ctx, px, y, pw, 36, 18);
      ctx.fillStyle = pillBg;
      ctx.fill();
      ctx.strokeStyle = pillBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = pillText;
      ctx.fillText(name, px + 14, y + 24);
      px += pw + 10;
    }
  };

  drawSkillRow(
    "CAN TEACH",
    portfolio.teach_skills.map((s) => s.name),
    396,
    dark ? "rgba(79,70,229,0.28)" : "#e0e7ff",
    dark ? "rgba(129,140,248,0.45)" : "#c7d2fe",
    dark ? "#e0e7ff" : "#3730a3"
  );

  drawSkillRow(
    "LEARNING",
    portfolio.learn_skills.map((s) => s.name),
    452,
    dark ? "rgba(139,92,246,0.16)" : "#f5f3ff",
    dark ? "rgba(167,139,250,0.4)" : "#ddd6fe",
    dark ? "#ddd6fe" : "#5b21b6"
  );

  // Footer divider
  ctx.beginPath();
  ctx.moveTo(startX, 520);
  ctx.lineTo(W - startX, 520);
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.10)" : "rgba(15,23,42,0.08)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = textMuted;
  ctx.font = "500 18px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(
    `${portfolio.achievements.length} unlocked ${portfolio.achievements.length === 1 ? "badge" : "badges"}  •  Verified Peer-to-Peer Learning`,
    startX,
    556
  );

  ctx.textAlign = "right";
  ctx.fillStyle = dark ? "#a5b4fc" : "#4f46e5";
  ctx.font = "600 17px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(truncateText(ctx, shareUrl.replace(/^https?:\/\//, ""), 460), W - startX, 556);
}

export function ShareCardModal({ open, portfolio, onClose }: ShareCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [darkCard, setDarkCard] = useState(true);
  const [copied, setCopied] = useState(false);

  const shareUrl = portfolio ? `${window.location.origin}/u/${portfolio.user_id}` : "";

  useEffect(() => {
    if (!open || !portfolio || !canvasRef.current) return;
    let cancelled = false;
    const canvas = canvasRef.current;

    // Render immediately with initials so modal is instant
    renderCardToCanvas(canvas, portfolio, darkCard, shareUrl, null);

    // Attempt CORS-safe avatar load to upgrade the card if allowed
    if (portfolio.avatar_url) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (!cancelled && canvasRef.current) {
          renderCardToCanvas(canvasRef.current, portfolio, darkCard, shareUrl, img);
        }
      };
      img.src = portfolio.avatar_url;
    }

    return () => {
      cancelled = true;
    };
  }, [open, portfolio, darkCard, shareUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !portfolio) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const slug = portfolio.full_name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `peerloop-card-${slug || "student"}.png`;
      a.click();
      toast.success("Portfolio card downloaded as PNG!");
    } catch {
      toast.error("Could not export card image.");
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("Public portfolio link copied!");
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Share PeerLoop Portfolio Card"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--fg)]">Shareable Portfolio Card</h2>
            <p className="text-xs text-[var(--muted-fg)]">
              1200×630 PNG ready for GitHub READMEs, LinkedIn, or resumes.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setDarkCard((v) => !v)}
              aria-label={darkCard ? "Switch card to light theme" : "Switch card to dark theme"}
              title={darkCard ? "Light card" : "Dark card"}
            >
              {darkCard ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Live Card Preview */}
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-black/5">
          <canvas ref={canvasRef} className="block h-auto w-full" />
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-2 text-xs text-[var(--muted-fg)]">
            <span className="truncate font-mono">{shareUrl}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
              {copied ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy Link"}
            </Button>
            <Link to={`/u/${portfolio.user_id}`} onClick={onClose}>
              <Button type="button" variant="outline" size="sm">
                <ExternalLink className="h-4 w-4" />
                Open Page
              </Button>
            </Link>
            <Button type="button" size="sm" onClick={handleDownload}>
              <Download className="h-4 w-4" />
              Download PNG
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
