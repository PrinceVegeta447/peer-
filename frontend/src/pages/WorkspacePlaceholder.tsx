import { Layers } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

interface WorkspacePlaceholderProps {
  title: string;
  phase: string;
  description: string;
}

/**
 * Honest Phase 1 placeholder for authenticated routes whose backend tables/APIs
 * land in Phases 2–6. Avoids fake/hardcoded production data.
 */
export function WorkspacePlaceholder({ title, phase, description }: WorkspacePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          {phase}
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">{title}</h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">{description}</p>
      </div>

      <Card className="flex flex-col items-center justify-center py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--primary)]">
          <Layers className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">
          Scheduled for {phase}
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[var(--muted-fg)]">
          PeerLoop never displays fabricated production stats. This module will connect directly to
          the PostgreSQL-backed FastAPI endpoints once {phase} is implemented.
        </p>
      </Card>
    </div>
  );
}
