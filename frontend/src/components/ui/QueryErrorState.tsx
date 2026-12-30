import { AlertCircle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface QueryErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}

export function QueryErrorState({
  title = "Unable to load data",
  message = "Something went wrong while contacting the server. Please try again.",
  onRetry,
  isRetrying = false,
}: QueryErrorStateProps) {
  return (
    <Card
      className="flex flex-col items-center gap-3 p-8 text-center"
      role="alert"
      aria-live="polite"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/10 text-[var(--destructive)]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-[var(--fg)]">{title}</h2>
        <p className="max-w-md text-xs leading-relaxed text-[var(--muted-fg)]">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" isLoading={isRetrying} onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </Button>
      )}
    </Card>
  );
}
