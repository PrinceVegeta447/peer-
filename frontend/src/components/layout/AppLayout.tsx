import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  Calendar,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";

import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { NotificationBell } from "@/components/messaging/NotificationBell";
import { Button } from "@/components/ui/button";
import { PeerLoopLogo } from "@/components/ui/logo";
import { cn, getInitials } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

const sidebarNav = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Explore Students", to: "/explore", icon: Compass },
  { label: "Find Partners", to: "/matches", icon: Sparkles },
  { label: "Connections", to: "/connections", icon: Users },
  { label: "Sessions", to: "/sessions", icon: Calendar },
  { label: "Messages", to: "/messages", icon: MessageSquare },
  { label: "Notifications", to: "/notifications", icon: Bell },
  { label: "Leaderboard", to: "/leaderboard", icon: Trophy },
  { label: "My Statistics", to: "/statistics", icon: BarChart3 },
  { label: "Settings", to: "/settings", icon: Settings },
];

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const { profile, supabaseUser, signOut } = useAuthStore();

  const displayName =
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
          <div className="mb-2 flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--primary)]">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--fg)]">{displayName}</p>
              <p className="truncate text-xs text-[var(--muted-fg)]">
                {profile?.email || supabaseUser?.email || ""}
              </p>
            </div>
          </div>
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
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="hidden text-xs font-medium text-[var(--muted-fg)] lg:block">
            PeerLoop Student Workspace
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
