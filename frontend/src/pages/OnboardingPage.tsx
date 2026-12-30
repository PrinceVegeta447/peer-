import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const onboardingSteps = [
  "Personal Information (college, branch, year, bio)",
  "Skills I Can Teach (multi-select + custom suggestions)",
  "Skills I Want to Learn (multi-select)",
  "Learning Preferences (language, mode, availability, weekly goals)",
  "Preview & Confirm Profile",
];

export function OnboardingPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          Phase 2 Onboarding Wizard
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
          Complete your PeerLoop profile
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">
          The interactive 5-step onboarding wizard connects directly to the PostgreSQL schema and
          skills API introduced in Phase 2.
        </p>
      </div>

      <Card className="p-6">
        <ul className="space-y-3">
          {onboardingSteps.map((step, index) => (
            <li key={step} className="flex items-center gap-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--primary)]">
                {index + 1}
              </span>
              <span className="text-[var(--fg)]">{step}</span>
              <CheckCircle2 className="ml-auto h-4 w-4 text-[var(--border)]" />
            </li>
          ))}
        </ul>

        <div className="mt-6 flex justify-end">
          <Link to="/dashboard">
            <Button variant="outline">
              Go to Dashboard
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
