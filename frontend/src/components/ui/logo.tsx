import { useId } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

interface PeerLoopLogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
  to?: string | null;
}

const iconSizes = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-10 w-10",
} as const;

const textSizes = {
  sm: "text-base",
  md: "text-lg",
  lg: "text-2xl",
} as const;

/**
 * PeerLoop Brand Mark
 * Two interlocked directional arcs forming a continuous reciprocal exchange loop.
 */
export function PeerLoopMark({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const bgId = `pl-bg-${uid}`;
  const arcAId = `pl-arca-${uid}`;
  const arcBId = `pl-arcb-${uid}`;
  const glowId = `pl-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="52%" stopColor="#5B21B6" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <radialGradient id={glowId} cx="30%" cy="22%" r="70%">
          <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#4338CA" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={arcAId} x1="10" y1="14" x2="34" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E0E7FF" />
        </linearGradient>
        <linearGradient id={arcBId} x1="38" y1="34" x2="14" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DDD6FE" />
          <stop offset="100%" stopColor="#A5F3FC" />
        </linearGradient>
      </defs>

      {/* Rounded squircle badge */}
      <rect width="48" height="48" rx="13" fill={`url(#${bgId})`} />
      <rect width="48" height="48" rx="13" fill={`url(#${glowId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="46.5"
        height="46.5"
        rx="12.25"
        stroke="white"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />

      {/* Back loop (Peer B -> Peer A) */}
      <path
        d="M28.8 16.2C33.4 16.2 37 19.6 37 24C37 28.4 33.4 31.8 28.8 31.8C24.6 31.8 22.8 28.2 20.8 24.4"
        stroke={`url(#${arcBId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Front loop (Peer A -> Peer B) */}
      <path
        d="M19.2 31.8C14.6 31.8 11 28.4 11 24C11 19.6 14.6 16.2 19.2 16.2C23.4 16.2 25.2 19.8 27.2 23.6"
        stroke={`url(#${arcAId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Subtle directional nodes representing two connected learners */}
      <circle cx="17.8" cy="24" r="2.2" fill="#FFFFFF" />
      <circle cx="30.2" cy="24" r="2.2" fill="#A5F3FC" />
    </svg>
  );
}

export function PeerLoopLogo({
  className,
  showWordmark = true,
  size = "md",
  to = "/",
}: PeerLoopLogoProps) {
  const content = (
    <span className={cn("group inline-flex items-center gap-2.5 select-none", className)}>
      <PeerLoopMark
        className={cn(
          iconSizes[size],
          "rounded-[27%] shadow-sm transition-transform duration-200 group-hover:scale-105"
        )}
      />
      {showWordmark && (
        <span
          className={cn(
            "font-[var(--font-display)] font-extrabold tracking-[-0.03em] text-[var(--fg)] leading-none",
            textSizes[size]
          )}
        >
          Peer
          <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">
            Loop
          </span>
        </span>
      )}
    </span>
  );

  if (to === null) return content;
  return (
    <Link to={to} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
