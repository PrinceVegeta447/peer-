import { useState } from "react";
import { NavLink, Link, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  Calendar,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Sparkles,
  Trophy,
  Users,
  UsersRound,
  X,
} from "lucide-react";

import { CommandPalette } from "@/components/layout/CommandPalette";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { NotificationBell } from "@/components/messaging/NotificationBell";
import { Button } from "@/components/ui/button";
import { PeerLoopLogo } from "@/components/ui/logo";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

const sidebarNav = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Explore Students", to: "/explore", icon: Compass },
  { label: "Find Partners", to: "/matches", icon: Sparkles },
  { label: "Connections", to: "/connections", icon: Users },
  { label: "Study Circles", to: "/circles", icon: UsersRound },
  { label: "Sessions", to: "/sessions", icon: Calendar },
  { label: "Messages", to: "/messages", icon: MessageSquare },
  { label: "Notifications", to: "/notifications", icon: Bell },
  { label: "Leaderboard", to: "/leaderboard", icon: Trophy },
  { label: "My Statistics", to: "/statistics", icon: BarChart3 },
  { label: "Settings", to: "/settings", icon: Settings },
];

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const navigate = useNavigate();
  const { profile, supabaseUser, signOut } = useAuthStore();

  const myProfileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: api.getMyProfile,
    enabled: Boolean(profile || supabaseUser),
    staleTime: 60_000,
    retry: false,
  });

  const avatarUrl =
    myProfileQuery.data?.avatar_url ||
    (supabaseUser?.user_metadata?.avatar_url as string | undefined) ||
    null;

  const displayName =
    myProfileQuery.data?.full_name ||
    profile?.full_name ||
    (supabaseUser?.user_metadata?.full_name as string | undefined) ||
    supabaseUser?.email ||
    "Student";

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-5">
          <PeerLoopLogo to="/dashboard" />
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {sidebarNav.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-[var(--accent-soft)] text-[var(--primary)]"
                    : "text-[var(--muted-fg)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[var(--border)] p-3">
          <Link
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            className="mb-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-[var(--surface-muted)]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--primary)]">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(displayName)
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--fg)]">{displayName}</p>
              <p className="truncate text-xs text-[var(--muted-fg)]">
                {profile?.email || supabaseUser?.email || ""}
              </p>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-start text-[var(--muted-fg)] hover:text-[var(--destructive)]"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--bg)]/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <PeerLoopLogo to="/dashboard" />
          </div>
          <div className="hidden text-xs font-medium text-[var(--muted-fg)] lg:block">
            PeerLoop Student Workspace
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--muted-fg)] transition-colors hover:border-[var(--primary)]/40 hover:text-[var(--fg)] sm:w-52 sm:justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Search…</span>
              </span>
              <kbd className="hidden rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold sm:inline">
                Ctrl K
              </kbd>
            </button>
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
