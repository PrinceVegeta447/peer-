import { Link } from "react-router-dom";
import { ArrowRight, Code2, Database, Lock, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const pillars = [
  {
    icon: Sparkles,
    title: "Deterministic Matching",
    description:
      "Every compatibility score (0–100) is transparently calculated from reciprocal skills (45 pts), availability overlap (20 pts), language (15 pts), learning preference (10 pts), and profile completeness (10 pts).",
  },
  {
    icon: Lock,
    title: "Security First",
    description:
      "Authentication credentials live exclusively in Supabase Auth. The FastAPI backend verifies JWT signatures server-side and never trusts frontend-supplied user IDs.",
  },
  {
    icon: Database,
    title: "Normalized Relational Data",
    description:
      "Built on PostgreSQL with SQLAlchemy 2.0 and Alembic migrations across 18 normalized tables covering profiles, skills, matching, connections, sessions, messaging, reviews, and XP.",
  },
  {
    icon: Code2,
    title: "Production-Oriented MVP",
    description:
      "Clean layered architecture separating React UI, typed API services, FastAPI routers, domain services, and repository queries for long-term maintainability.",
  },
];

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <Badge className="mb-4">About PeerLoop</Badge>
        <h1 className="text-4xl font-bold tracking-tight text-[var(--fg)]">
          Built to make peer learning structured, mutual, and rewarding.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--muted-fg)]">
          PeerLoop started with a simple idea:{" "}
          <strong className="text-[var(--fg)]">
            everyone knows something that someone else wants to learn.
          </strong>{" "}
          Whether you are a college student preparing for exams, a self-learner picking up React or
          Python, or a designer sharpening programming fundamentals, the fastest way to grow is
          alongside a compatible partner.
        </p>
      </div>

      <div className="mt-12 grid gap-5 md:grid-cols-2">
        {pillars.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--primary)]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[var(--fg)]">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted-fg)]">
                {item.description}
              </p>
            </Card>
          );
        })}
      </div>

      <Card className="mt-12 flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-[var(--fg)]">Ready to join the loop?</h2>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Create an account to set up your profile, teaching skills, and learning goals.
          </p>
        </div>
        <Link to="/register">
          <Button>
            Get Started
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </Card>
    </div>
  );
}
