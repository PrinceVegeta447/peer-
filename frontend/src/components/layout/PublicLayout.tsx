import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Github, Menu, X } from "lucide-react";

import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { PeerLoopLogo } from "@/components/ui/logo";
import { useAuthStore } from "@/stores/authStore";

const navLinks = [
  { label: "How It Works", to: "/#how-it-works" },
  { label: "Features", to: "/#features" },
  { label: "About", to: "/about" },
];

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const session = useAuthStore((s) => s.session);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--fg)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <PeerLoopLogo />

          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.map((item) =>
              item.to.startsWith("/#") ? (
                <a
                  key={item.to}
                  href={item.to}
                  className="text-sm font-medium text-[var(--muted-fg)] transition-colors hover:text-[var(--fg)]"
                >
                  {item.label}
                </a>
              ) : (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `text-sm font-medium transition-colors ${
                      isActive ? "text-[var(--primary)]" : "text-[var(--muted-fg)] hover:text-[var(--fg)]"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              )
            )}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <ThemeToggle />
            {session ? (
              <Link to="/dashboard">
                <Button size="sm">Open Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 md:hidden">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {navLinks.map((item) =>
                item.to.startsWith("/#") ? (
                  <a
                    key={item.to}
                    href={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  >
                    {item.label}
                  </Link>
                )
              )}
              <div className="mt-2 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
                {session ? (
                  <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">Open Dashboard</Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMobileOpen(false)}>
                      <Button variant="outline" className="w-full">
                        Sign in
                      </Button>
                    </Link>
                    <Link to="/register" onClick={() => setMobileOpen(false)}>
                      <Button className="w-full">Get Started</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <PeerLoopLogo />
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--muted-fg)]">
                Everyone knows something that someone else wants to learn. Exchange skills, find
                study buddies, and grow through structured peer sessions.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                Platform
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li>
                  <a href="/#how-it-works" className="text-[var(--fg)]/80 hover:text-[var(--primary)]">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="/#features" className="text-[var(--fg)]/80 hover:text-[var(--primary)]">
                    Features
                  </a>
                </li>
                <li>
                  <Link to="/about" className="text-[var(--fg)]/80 hover:text-[var(--primary)]">
                    About PeerLoop
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                Project
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li>
                  <Link to="/register" className="text-[var(--fg)]/80 hover:text-[var(--primary)]">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="text-[var(--fg)]/80 hover:text-[var(--primary)]">
                    Sign In
                  </Link>
                </li>
                <li>
                  <a
                    href="https://github.com/PrinceVegeta447/peer-"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[var(--fg)]/80 hover:text-[var(--primary)]"
                  >
                    <Github className="h-4 w-4" />
                    GitHub Repository
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-[var(--border)] pt-6 text-xs text-[var(--muted-fg)] sm:flex-row">
            <p>© {new Date().getFullYear()} PeerLoop. Open-source portfolio MVP.</p>
            <div className="flex items-center gap-5">
              <span>Built with React, FastAPI & Supabase</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
