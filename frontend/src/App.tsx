import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";

import { AppLayout } from "@/components/layout/AppLayout";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { AboutPage } from "@/pages/AboutPage";
import { ConnectionsPage } from "@/pages/ConnectionsPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ExplorePage } from "@/pages/ExplorePage";
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";
import { MatchesPage } from "@/pages/MatchesPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { OnboardingPage } from "@/pages/OnboardingPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { ResetPasswordPage } from "@/pages/ResetPasswordPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { StudentProfilePage } from "@/pages/StudentProfilePage";
import { WorkspacePlaceholder } from "@/pages/WorkspacePlaceholder";
import { ProtectedRoute, PublicOnlyRoute } from "@/routes/Guards";
import { useAuthStore } from "@/stores/authStore";
import { useThemeStore } from "@/stores/themeStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

export function App() {
  const initTheme = useThemeStore((s) => s.initTheme);
  const theme = useThemeStore((s) => s.theme);
  const initializeAuth = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initTheme();
    return initializeAuth();
  }, [initTheme, initializeAuth]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Public pages */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            </Route>
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Authenticated onboarding */}
          <Route element={<ProtectedRoute requireOnboarding={false} />}>
            <Route element={<AppLayout />}>
              <Route path="/onboarding" element={<OnboardingPage />} />
            </Route>
          </Route>

          {/* Authenticated workspace */}
          <Route element={<ProtectedRoute requireOnboarding />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/matches" element={<MatchesPage />} />
              <Route path="/students/:userId" element={<StudentProfilePage />} />
              <Route path="/connections" element={<ConnectionsPage />} />
              <Route
                path="/sessions"
                element={
                  <WorkspacePlaceholder
                    title="Learning Sessions"
                    phase="Phase 4"
                    description="Create, invite, schedule, and track upcoming and past peer learning sessions."
                  />
                }
              />
              <Route
                path="/sessions/:sessionId"
                element={
                  <WorkspacePlaceholder
                    title="Session Details"
                    phase="Phase 4"
                    description="Access private session details, meeting links, participants, and status controls."
                  />
                }
              />
              <Route
                path="/messages"
                element={
                  <WorkspacePlaceholder
                    title="Messages"
                    phase="Phase 5"
                    description="Real-time one-to-one messaging between accepted connections via Supabase Realtime."
                  />
                }
              />
              <Route
                path="/notifications"
                element={
                  <WorkspacePlaceholder
                    title="Notifications"
                    phase="Phase 5"
                    description="Real-time updates for connection requests, messages, and session activity."
                  />
                }
              />
              <Route
                path="/leaderboard"
                element={
                  <WorkspacePlaceholder
                    title="Community Leaderboard"
                    phase="Phase 6"
                    description="Rankings driven by server-validated XP earned through teaching and learning."
                  />
                }
              />
              <Route
                path="/statistics"
                element={
                  <WorkspacePlaceholder
                    title="My Learning Statistics"
                    phase="Phase 6"
                    description="Interactive Recharts analytics for learning hours, sessions, and streak progress."
                  />
                }
              />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster richColors position="top-right" theme={theme} />
    </QueryClientProvider>
  );
}

export default App;
