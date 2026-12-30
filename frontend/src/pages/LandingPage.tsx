import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const steps = [
  {
    step: "01",
    title: "Create Your Profile",
    description: "Share your college, learning style, weekly goals, and preferred time slots.",
  },
  {
    step: "02",
    title: "Add Skills You Can Teach",
    description: "List topics you know well — from Python and Figma to Calculus or Public Speaking.",
  },
  {
    step: "03",
    title: "Select Skills You Want to Learn",
    description: "Pick the exact skills you want to build next so our engine knows your goals.",
  },
  {
    step: "04",
    title: "Find Compatible Partners",
    description: "Review deterministic 0–100 match scores with clear reasons why you fit.",
  },
  {
    step: "05",
    title: "Schedule & Start Learning",
    description: "Connect, book 1:1 sessions, message in real time, and track your XP progress.",
  },
];

const features = [
  {
    icon: Sparkles,
    title: "Smart Peer Matching",
    description:
      "Deterministic 0–100 compatibility scoring across reciprocal skills, availability, language, and learning style.",
  },
  {
    icon: ArrowLeftRight,
    title: "Skill Exchange",
    description:
      "Trade strengths directly — teach what you already know while learning something new from a motivated peer.",
  },
  {
    icon: Users,
    title: "Study Partners",
    description:
      "Prefer learning the same subject together? Switch modes to connect with classmates preparing for the same goals.",
  },
  {
    icon: CalendarClock,
    title: "Collaborative Sessions",
    description:
      "Schedule timezone-aware learning sessions, manage invites and requests, and keep meeting links in one place.",
  },
  {
    icon: BarChart3,
    title: "Progress Tracking",
    description:
      "Visualize learning hours, completed sessions, skill growth, and weekly consistency right on your dashboard.",
  },
  {
    icon: Trophy,
    title: "Community Leaderboard",
    description:
      "Earn server-verified XP for teaching, completing sessions, and helpful reviews — unlock milestone achievements.",
  },
];

const sampleStories = [
  {
    quote:
      "I traded Python tutoring for weekly Figma feedback. Having a reciprocal partner kept both of us showing up every Tuesday evening.",
    name: "Aarav Mehta (Sample Profile)",
    meta: "Computer Science • Skill Exchange: Python ↔ UI/UX",
    initials: "AM",
  },
  {
    quote:
      "Finding someone else grinding Data Structures in the exact same time zone turned solitary problem-solving into focused pair sessions.",
    name: "Hannah Lin (Sample Profile)",
    meta: "Software Engineering • Study Together: DSA",
    initials: "HL",
  },
  {
    quote:
      "The compatibility breakdown makes reaching out natural — we already knew our schedules, languages, and goals aligned before messaging.",
    name: "Sofia Alvarez (Sample Profile)",
    meta: "Product Design • Skill Exchange: Figma ↔ JavaScript",
    initials: "SA",
  },
];

export function LandingPage() {
  return (
    <div className="overflow-x-clip">
      {/* Hero Section */}
      <section className="relative border-b border-[var(--border)] grid-backdrop">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-gradient-to-b from-indigo-500/8 via-violet-500/5 to-transparent dark:from-indigo-500/12" />
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="lg:col-span-6"
            >
              <Badge className="mb-5">
                <Sparkles className="h-3.5 w-3.5" />
                Peer-to-Peer Learning & Skill Exchange
              </Badge>

              <h1 className="text-4xl font-extrabold tracking-tight text-[var(--fg)] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
                Learn Together.{" "}
                <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">
                  Grow Together.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--muted-fg)]">
                Discover people who can teach what you want to learn, while sharing the skills you
                already have.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/register">
                  <Button size="lg" className="w-full sm:w-auto">
                    Find Your Learning Partner
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#how-it-works">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    Explore How It Works
                  </Button>
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[var(--muted-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                  Skill Exchange & Study Together modes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                  Explainable 0–100 compatibility score
                </span>
              </div>
            </motion.div>

            {/* Visual representation of students connecting through shared skills */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: "easeOut" }}
              className="lg:col-span-6"
            >
              <div className="card-elevated relative rounded-3xl p-6 sm:p-7">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                    Illustrative Match Example
                  </span>
                  <Badge variant="success">92% Match</Badge>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
                        A
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[var(--fg)]">Student A</p>
                        <p className="text-xs text-[var(--muted-fg)]">CS Junior • Evenings</p>
                      </div>
                    </div>
                    <div className="mt-4 space-y-2.5 text-xs">
                      <div>
                        <p className="mb-1.5 font-medium text-[var(--muted-fg)]">Can teach</p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge>Python</Badge>
                          <Badge variant="secondary">C++</Badge>
                        </div>
                      </div>
                      <div>
                        <p className="mb-1.5 font-medium text-[var(--muted-fg)]">Wants to learn</p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="outline">UI/UX Design</Badge>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">
                        B
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[var(--fg)]">Student B</p>
                        <p className="text-xs text-[var(--muted-fg)]">Design Senior • Evenings</p>
                      </div>
                    </div>
                    <div className="mt-4 space-y-2.5 text-xs">
                      <div>
                        <p className="mb-1.5 font-medium text-[var(--muted-fg)]">Can teach</p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge>UI/UX Design</Badge>
                          <Badge variant="secondary">Figma</Badge>
                        </div>
                      </div>
                      <div>
                        <p className="mb-1.5 font-medium text-[var(--muted-fg)]">Wants to learn</p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="outline">Python</Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Exchange connector */}
                <div className="my-4 flex items-center justify-center gap-3 rounded-xl border border-indigo-500/20 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--primary)]">
                  <span>Python</span>
                  <ArrowLeftRight className="h-4 w-4" />
                  <span>UI/UX Design</span>
                  <span className="hidden text-[var(--muted-fg)] sm:inline">
                    • Reciprocal Skill Exchange
                  </span>
                </div>

                {/* Match reasons */}
                <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
                  <p className="text-xs font-semibold text-[var(--fg)]">Why you matched</p>
                  <ul className="space-y-1.5 text-xs text-[var(--muted-fg)]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                      They can teach you Python.
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                      You can teach them UI/UX Design.
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                      Both prefer evening sessions & speak English.
                    </li>
                  </ul>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Philosophy Strip */}
      <section className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-4 py-12 text-center sm:px-6">
          <BookOpen className="h-6 w-6 text-[var(--primary)]" />
          <p className="mt-3 font-[var(--font-display)] text-xl font-semibold tracking-tight text-[var(--fg)] sm:text-2xl">
            “Everyone knows something that someone else wants to learn.”
          </p>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted-fg)]">
            Two learning modes in one platform — trade complementary skills in{" "}
            <strong className="text-[var(--fg)]">Skill Exchange</strong> or team up on the same
            subject with <strong className="text-[var(--fg)]">Study Together</strong>.
          </p>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="secondary" className="mb-3">
            How It Works
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-4xl">
            From signup to your first learning session
          </h2>
          <p className="mt-3 text-base text-[var(--muted-fg)]">
            Five simple steps to turn what you already know into momentum for what you want to
            learn next.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {steps.map((item, idx) => (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
            >
              <Card className="h-full p-5 transition-colors hover:border-[var(--primary)]/40">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-xs font-bold text-[var(--primary)]">
                  {item.step}
                </span>
                <h3 className="mt-4 text-sm font-semibold text-[var(--fg)]">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--muted-fg)]">
                  {item.description}
                </p>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section
        id="features"
        className="border-y border-[var(--border)] bg-[var(--surface-muted)]/50"
      >
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="secondary" className="mb-3">
              Platform Features
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-4xl">
              Built for focused student collaboration
            </h2>
            <p className="mt-3 text-base text-[var(--muted-fg)]">
              Not another noisy group chat. Structured discovery, scheduling, messaging, and
              progress tracking designed around real learning outcomes.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, idx) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.35, delay: idx * 0.05 }}
                >
                  <Card className="h-full p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--primary)]/35">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--primary)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-[var(--fg)]">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--muted-fg)]">
                      {feature.description}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Sample / Demo Testimonials */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="warning" className="mb-3">
            Sample / Demo Scenarios
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-4xl">
            How students use PeerLoop
          </h2>
          <p className="mt-3 text-sm text-[var(--muted-fg)]">
            Illustrative sample scenarios showing common Skill Exchange and Study Together journeys
            (not real customer reviews).
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {sampleStories.map((story) => (
            <Card key={story.name} className="flex h-full flex-col justify-between p-6">
              <p className="text-sm leading-relaxed text-[var(--fg)]/90">“{story.quote}”</p>
              <div className="mt-6 flex items-center gap-3 border-t border-[var(--border)] pt-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--primary)]">
                  {story.initials}
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--fg)]">{story.name}</p>
                  <p className="text-[11px] text-[var(--muted-fg)]">{story.meta}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-6 py-14 text-center text-white shadow-lg sm:px-12">
          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            Ready to share what you know and learn what’s next?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-indigo-100 sm:text-base">
            Create your free PeerLoop profile and get matched with compatible learning partners in
            minutes.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/register">
              <Button
                size="lg"
                className="w-full bg-white text-indigo-700 hover:bg-indigo-50 sm:w-auto"
              >
                Create Your Profile
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/about">
              <Button
                size="lg"
                variant="outline"
                className="w-full border-white/30 bg-transparent text-white hover:bg-white/10 sm:w-auto"
              >
                Learn About PeerLoop
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
