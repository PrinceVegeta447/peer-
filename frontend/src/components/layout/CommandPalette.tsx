import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  Compass,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  User,
  Users,
  UsersRound,
} from "lucide-react";

import { api } from "@/services/api";
import { cn, getInitials } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useThemeStore } from "@/stores/themeStore";

interface CommandItem {
  id: string;
  group: "Pages" | "Quick Actions" | "Students" | "Sessions";
  label: string;
  subtitle?: string;
  icon: typeof LayoutDashboard;
  avatarText?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const { theme, toggleTheme } = useThemeStore();
  const myUserId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "");

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setDebouncedQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(id);
  }, [query]);

  // Live backend search for students & upcoming sessions when palette is open
  const studentsQuery = useQuery({
    queryKey: ["cmd-students", debouncedQuery],
    queryFn: () =>
      api.searchUsers({
        q: debouncedQuery || undefined,
        page: 1,
        page_size: 4,
      }),
    enabled: open && debouncedQuery.length >= 2,
    staleTime: 15_000,
  });

  const sessionsQuery = useQuery({
    queryKey: ["cmd-sessions"],
    queryFn: () => api.listSessions("upcoming"),
    enabled: open,
    staleTime: 30_000,
  });

  const closeAnd = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();

    const pages: CommandItem[] = [
      { id: "p-dash", group: "Pages", label: "Dashboard", subtitle: "Overview, streaks & heatmap", icon: LayoutDashboard, onSelect: () => closeAnd(() => navigate("/dashboard")) },
      { id: "p-explore", group: "Pages", label: "Explore Students", subtitle: "Search peers across skills & colleges", icon: Compass, onSelect: () => closeAnd(() => navigate("/explore")) },
      { id: "p-matches", group: "Pages", label: "Find Learning Partners", subtitle: "Smart compatibility matches", icon: Sparkles, onSelect: () => closeAnd(() => navigate("/matches")) },
      { id: "p-conns", group: "Pages", label: "My Connections", subtitle: "Manage accepted peers & requests", icon: Users, onSelect: () => closeAnd(() => navigate("/connections")) },
      { id: "p-circles", group: "Pages", label: "Study Circles", subtitle: "Topic-based cohorts & discussions", icon: UsersRound, onSelect: () => closeAnd(() => navigate("/circles")) },
      { id: "p-sessions", group: "Pages", label: "Learning Sessions", subtitle: "Upcoming, past & calendar view", icon: Calendar, onSelect: () => closeAnd(() => navigate("/sessions")) },
      { id: "p-messages", group: "Pages", label: "Messages", subtitle: "Real-time 1:1 conversations", icon: MessageSquare, onSelect: () => closeAnd(() => navigate("/messages")) },
      { id: "p-notif", group: "Pages", label: "Notifications", subtitle: "Activity feed & updates", icon: Bell, onSelect: () => closeAnd(() => navigate("/notifications")) },
      { id: "p-leader", group: "Pages", label: "XP Leaderboard", subtitle: "Community rankings", icon: Trophy, onSelect: () => closeAnd(() => navigate("/leaderboard")) },
      { id: "p-stats", group: "Pages", label: "My Statistics", subtitle: "Streaks, heatmap & achievements", icon: BarChart3, onSelect: () => closeAnd(() => navigate("/statistics")) },
      { id: "p-settings", group: "Pages", label: "Account Settings", subtitle: "Profile, skills & preferences", icon: Settings, onSelect: () => closeAnd(() => navigate("/settings")) },
    ];

    const actions: CommandItem[] = [
      {
        id: "a-theme",
        group: "Quick Actions",
        label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        subtitle: "Toggle interface appearance",
        icon: theme === "dark" ? Sun : Moon,
        onSelect: () => closeAnd(toggleTheme),
      },
      ...(myUserId
        ? [
            {
              id: "a-portfolio",
              group: "Quick Actions" as const,
              label: "Open My Public Portfolio",
              subtitle: `/u/${myUserId.slice(0, 8)}…`,
              icon: User,
              onSelect: () => closeAnd(() => navigate(`/u/${myUserId}`)),
            },
          ]
        : []),
    ];

    const filteredPages = q
      ? pages.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            (i.subtitle?.toLowerCase().includes(q) ?? false)
        )
      : pages;

    const filteredActions = q
      ? actions.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            (i.subtitle?.toLowerCase().includes(q) ?? false)
        )
      : actions;

    const studentItems: CommandItem[] = (studentsQuery.data?.items ?? []).map((s) => ({
      id: `u-${s.user_id}`,
      group: "Students",
      label: s.full_name,
      subtitle: [s.college, `${s.compatibility_score}% match`].filter(Boolean).join(" · "),
      icon: User,
      avatarText: getInitials(s.full_name),
      onSelect: () => closeAnd(() => navigate(`/students/${s.user_id}`)),
    }));

    const sessionItems: CommandItem[] = (sessionsQuery.data ?? [])
      .filter((s) =>
        !q
          ? true
          : s.title.toLowerCase().includes(q) || s.topic.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((s) => ({
        id: `s-${s.id}`,
        group: "Sessions",
        label: s.title,
        subtitle: `${s.topic} · ${new Date(s.scheduled_at).toLocaleDateString()}`,
        icon: Calendar,
        onSelect: () => closeAnd(() => navigate(`/sessions/${s.id}`)),
      }));

    return [...filteredPages, ...filteredActions, ...sessionItems, ...studentItems];
  }, [query, theme, toggleTheme, myUserId, navigate, studentsQuery.data, sessionsQuery.data]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((idx) => (items.length ? (idx + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((idx) => (items.length ? (idx - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  if (!open) return null;

  const groups: Array<CommandItem["group"]> = ["Pages", "Quick Actions", "Sessions", "Students"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global command palette"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--muted-fg)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to a page, session, or search students..."
            className="flex-1 bg-transparent text-sm text-[var(--fg)] placeholder:text-[var(--muted-fg)] focus:outline-none"
          />
          <kbd className="hidden rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted-fg)] sm:inline">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--muted-fg)]">
              {studentsQuery.isFetching
                ? "Searching students…"
                : "No matches found. Try another search term."}
            </div>
          ) : (
            groups.map((group) => {
              const groupItems = items.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                    {group}
                  </p>
                  {groupItems.map((item) => {
                    const flatIdx = items.findIndex((i) => i.id === item.id);
                    const isActive = flatIdx === activeIndex;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(flatIdx)}
                        onClick={item.onSelect}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                          isActive
                            ? "bg-[var(--accent-soft)] text-[var(--primary)]"
                            : "text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {item.avatarText ? (
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/15 text-[10px] font-bold text-[var(--primary)]">
                              {item.avatarText}
                            </span>
                          ) : (
                            <Icon className="h-4 w-4 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{item.label}</p>
                            {item.subtitle && (
                              <p className="truncate text-[11px] text-[var(--muted-fg)]">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                        <ArrowRight
                          className={cn(
                            "h-3.5 w-3.5 shrink-0 transition-opacity",
                            isActive ? "opacity-100" : "opacity-0"
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 py-2 text-[10px] text-[var(--muted-fg)]">
          <span>Use ↑ ↓ to navigate · Enter to open</span>
          <span>Ctrl+K / ⌘K anywhere</span>
        </div>
      </div>
    </div>
  );
}
