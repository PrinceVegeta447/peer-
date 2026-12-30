import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";

import { AppLayout } from "@/components/layout/AppLayout";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { AboutPage } from "@/pages/AboutPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { OnboardingPage } from "@/pages/OnboardingPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { ResetPasswordPage } from "@/pages/ResetPasswordPage";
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
              <Route
                path="/explore"
                element={
                  <WorkspacePlaceholder
                    title="Explore Students"
                    phase="Phase 3"
                    description="Search and filter students by skills, college, language, availability, and learning mode."
                  />
                }
              />
              <Route
                path="/matches"
                element={
                  <WorkspacePlaceholder
                    title="Find Learning Partners"
                    phase="Phase 3"
                    description="Deterministic Skill Exchange and Study Together compatibility matches with clear reasons."
                  />
                }
              />
              <Route
                path="/students/:userId"
                element={
                  <WorkspacePlaceholder
                    title="Student Profile"
                    phase="Phase 3"
                    description="View a peer's skills, availability, reviews, ratings, and achievements."
                  />
                }
              />
              <Route
                path="/connections"
                element={
                  <WorkspacePlaceholder
                    title="My Connections"
                    phase="Phase 3"
                    description="Manage incoming, outgoing, and accepted peer learning connections."
                  />
                }
              />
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
              <Route
                path="/settings"
                element={
                  <WorkspacePlaceholder
                    title="Account Settings"
                    phase="Phase 2"
                    description="Manage your profile details, skills, availability, and preferences."
                  />
                }
              />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster richColors position="top-right" theme={theme} />
    </QueryClientProvider>
  );
}

export default App;
