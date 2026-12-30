import { useEffect, useRef } from "react";
import { Award, Download, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { TeachingCertificate } from "@/types/v4";

interface VerifiedCertificateModalProps {
  open: boolean;
  certificate: TeachingCertificate | null;
  onClose: () => void;
}

const TIER_META: Record<TeachingCertificate["tier"], { title: string; color: string }> = {
  top_mentor: { title: "TOP PEER MENTOR", color: "#d97706" },
  verified_mentor: { title: "VERIFIED PEER MENTOR", color: "#4f46e5" },
  peer_learner: { title: "ACTIVE PEER LEARNER", color: "#059669" },
};

function renderCertificate(canvas: HTMLCanvasElement, cert: TeachingCertificate) {
  const W = 1600;
  const H = 1130;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Crisp parchment-white background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#ffffff");
  bg.addColorStop(0.55, "#f8faff");
  bg.addColorStop(1, "#eef2ff");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Elegant double border
  ctx.strokeStyle = "#312e81";
  ctx.lineWidth = 10;
  ctx.strokeRect(42, 42, W - 84, H - 84);
  ctx.strokeStyle = "#818cf8";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  // Top accent bar
  const bar = ctx.createLinearGradient(64, 64, W - 64, 64);
  bar.addColorStop(0, "#4f46e5");
  bar.addColorStop(1, "#7c3aed");
  ctx.fillStyle = bar;
  ctx.fillRect(64, 64, W - 128, 12);

  // Brand header
  ctx.textAlign = "center";
  ctx.fillStyle = "#4f46e5";
  ctx.font = "800 32px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("PEERLOOP", W / 2, 168);

  ctx.fillStyle = "#64748b";
  ctx.font = "600 18px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("CERTIFICATE OF VERIFIED PEER LEARNING & MENTORSHIP", W / 2, 212);

  // Tier pill
  const tier = TIER_META[cert.tier];
  ctx.fillStyle = tier.color;
  ctx.fillRect(W / 2 - 190, 248, 380, 44);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 18px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(tier.title, W / 2, 277);

  // Recipient
  ctx.fillStyle = "#475569";
  ctx.font = "500 24px Georgia, serif";
  ctx.fillText("This certifies that", W / 2, 370);

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 68px Georgia, serif";
  ctx.fillText(cert.full_name, W / 2, 462);

  ctx.fillStyle = "#64748b";
  ctx.font = "500 24px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(cert.college || "PeerLoop Global Learning Community", W / 2, 514);

  // Underline
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(360, 548);
  ctx.lineTo(W - 360, 548);
  ctx.stroke();

  // Verified stats row
  const stats = [
    { label: "SESSIONS COMPLETED", value: String(cert.sessions_completed) },
    { label: "SESSIONS HOSTED", value: String(cert.sessions_hosted_completed) },
    { label: "TEACHING HOURS", value: `${cert.total_teaching_hours}h` },
    {
      label: "RELIABILITY",
      value: cert.reliability_pct !== null ? `${cert.reliability_pct}%` : "N/A",
    },
    {
      label: "AVG RATING",
      value: cert.review_count > 0 ? `${cert.avg_rating.toFixed(1)} / 5` : "New",
    },
  ];

  const colW = (W - 240) / stats.length;
  stats.forEach((st, i) => {
    const cx = 120 + colW * i + colW / 2;
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 44px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(st.value, cx, 668);

    ctx.fillStyle = "#64748b";
    ctx.font = "700 14px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(st.label, cx, 704);
  });

  // Skills line
  if (cert.top_skills.length > 0) {
    ctx.fillStyle = "#334155";
    ctx.font = "600 21px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillText(`Verified Teaching Topics:  ${cert.top_skills.join("  •  ")}`, W / 2, 800);
  }

  // Footer verification block
  const issuedDate = new Date(cert.issued_at).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const verifyUrl = `${window.location.origin}/u/${cert.user_id}`.replace(/^https?:\/\//, "");

  ctx.textAlign = "left";
  ctx.fillStyle = "#64748b";
  ctx.font = "600 16px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("ISSUED ON", 130, 956);
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(issuedDate, 130, 992);

  ctx.textAlign = "center";
  ctx.fillStyle = "#4f46e5";
  ctx.font = "700 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(cert.certificate_id, W / 2, 980);
  ctx.fillStyle = "#64748b";
  ctx.font = "500 15px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`Verify at ${verifyUrl}`, W / 2, 1012);

  ctx.textAlign = "right";
  ctx.fillStyle = "#64748b";
  ctx.font = "600 16px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("VERIFIED BY", W - 130, 956);
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("PeerLoop Platform", W - 130, 992);
}

export function VerifiedCertificateModal({
  open,
  certificate,
  onClose,
}: VerifiedCertificateModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open || !certificate || !canvasRef.current) return;
    renderCertificate(canvasRef.current, certificate);
  }, [open, certificate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !certificate) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `peerloop-certificate-${certificate.certificate_id}.png`;
    a.click();
    toast.success("Verified certificate downloaded!");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Verified PeerLoop Certificate"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-lg font-bold text-[var(--fg)]">
              <ShieldCheck className="h-5 w-5 text-[var(--primary)]" />
              Verified Teaching & Learning Certificate
            </h2>
            <p className="text-xs text-[var(--muted-fg)]">
              Certificate ID: <span className="font-mono font-semibold">{certificate.certificate_id}</span>
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {!certificate.eligible ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-center text-sm text-amber-800 dark:text-amber-200">
            <Award className="mx-auto mb-2 h-8 w-8" />
            Complete at least 1 learning session on PeerLoop to unlock your verified certificate.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-inner">
            <canvas ref={canvasRef} className="block h-auto w-full" />
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          {certificate.eligible && (
            <Button size="sm" onClick={handleDownload}>
              <Download className="h-4 w-4" />
              Download Certificate (PNG)
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
