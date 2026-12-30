import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

interface PeerLoopLogoProps {
  className?: string;
  showWordmark?: boolean;
  to?: string | null;
}

export function PeerLoopLogo({ className, showWordmark = true, to = "/" }: PeerLoopLogoProps) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
        >
          <path
            d="M8.5 15.5a4.5 4.5 0 0 1 0-7l2-2a4.5 4.5 0 0 1 6.36 6.36"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M15.5 8.5a4.5 4.5 0 0 1 0 7l-2 2a4.5 4.5 0 0 1-6.36-6.36"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-[var(--fg)]">
          Peer<span className="text-[var(--primary)]">Loop</span>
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
