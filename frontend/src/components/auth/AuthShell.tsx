import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { PeerLoopLogo } from "@/components/ui/logo";
import { isSupabaseConfigured } from "@/lib/supabase";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-12">
      {/* Left: Form */}
      <div className="flex flex-col justify-center px-4 py-12 sm:px-8 lg:col-span-6 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8">
            <PeerLoopLogo />
            <h1 className="mt-6 text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 text-sm text-[var(--muted-fg)]">{subtitle}</p>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-5 flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Supabase Auth not configured</p>
                <p className="mt-0.5 opacity-90">
                  Set <code className="font-mono">VITE_SUPABASE_URL</code> and{" "}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in{" "}
                  <code className="font-mono">frontend/.env</code> to enable live sign-in,
                  registration, and password recovery.
                </p>
              </div>
            </div>
          )}

          <div className="card-surface rounded-2xl p-6 sm:p-7">{children}</div>

          {footer && <div className="mt-6 text-center text-sm text-[var(--muted-fg)]">{footer}</div>}
        </div>
      </div>

      {/* Right: Visual Panel */}
      <div className="hidden flex-col justify-between bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-12 text-white lg:col-span-6 lg:flex">
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-medium backdrop-blur-xs">
          PeerLoop Student Community
        </div>

        <div className="max-w-lg">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            “Everyone knows something that someone else wants to learn.”
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-indigo-100">
            Exchange skills reciprocally or team up with peers studying the same topic. Every match
            is scored transparently and backed by real schedules.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-indigo-50">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Server-side verified Supabase JWT authentication
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              No passwords stored in the PeerLoop application database
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Built for Skill Exchange & Study Together workflows
            </li>
          </ul>
        </div>

        <p className="text-xs text-indigo-200/80">
          Phase 1 Foundation • React + FastAPI + Supabase
        </p>
      </div>
    </div>
  );
}
