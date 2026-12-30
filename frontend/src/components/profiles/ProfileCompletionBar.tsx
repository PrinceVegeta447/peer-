import { cn } from "@/lib/utils";

interface ProfileCompletionBarProps {
  percentage: number;
  className?: string;
  showHint?: boolean;
}

export function ProfileCompletionBar({
  percentage,
  className,
  showHint = true,
}: ProfileCompletionBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="text-[var(--muted-fg)]">Profile completion</span>
        <span className={clamped === 100 ? "text-[var(--success)] font-semibold" : "text-[var(--fg)]"}>
          {clamped}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            clamped === 100
              ? "bg-[var(--success)]"
              : "bg-gradient-to-r from-indigo-600 to-violet-600"
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showHint && clamped < 100 && (
        <p className="text-[11px] text-[var(--muted-fg)]">
          Reach 100% profile completion to earn <span className="font-semibold text-[var(--primary)]">+20 XP</span>.
        </p>
      )}
    </div>
  );
}
