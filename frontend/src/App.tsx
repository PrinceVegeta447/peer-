import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";

import { AppLayout } from "@/components/layout/AppLayout";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Skeleton } from "@/components/ui/card";
import { LandingPage } from "@/pages/LandingPage";
import { ProtectedRoute, PublicOnlyRoute } from "@/routes/Guards";
import { useAuthStore } from "@/stores/authStore";
import { useThemeStore } from "@/stores/themeStore";

// Route-level code-splitting for smaller initial bundle
const AboutPage = lazy(() => import("@/pages/AboutPage").then((m) => ({ default: m.AboutPage })));
const LoginPage = lazy(() => import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("@/pages/ResetPasswordPage").then((m) => ({ default: m.ResetPasswordPage })));
const OnboardingPage = lazy(() => import("@/pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage })));
const DashboardPage = lazy(() => import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const ExplorePage = lazy(() => import("@/pages/ExplorePage").then((m) => ({ default: m.ExplorePage })));
const MatchesPage = lazy(() => import("@/pages/MatchesPage").then((m) => ({ default: m.MatchesPage })));
const StudentProfilePage = lazy(() => import("@/pages/StudentProfilePage").then((m) => ({ default: m.StudentProfilePage })));
const PublicPortfolioPage = lazy(() => import("@/pages/PublicPortfolioPage").then((m) => ({ default: m.PublicPortfolioPage })));
const ConnectionsPage = lazy(() => import("@/pages/ConnectionsPage").then((m) => ({ default: m.ConnectionsPage })));
const CirclesPage = lazy(() => import("@/pages/CirclesPage").then((m) => ({ default: m.CirclesPage })));
const CircleDetailPage = lazy(() => import("@/pages/CircleDetailPage").then((m) => ({ default: m.CircleDetailPage })));
const SessionsPage = lazy(() => import("@/pages/SessionsPage").then((m) => ({ default: m.SessionsPage })));
const SessionDetailPage = lazy(() => import("@/pages/SessionDetailPage").then((m) => ({ default: m.SessionDetailPage })));
const SessionRoomPage = lazy(() => import("@/pages/SessionRoomPage").then((m) => ({ default: m.SessionRoomPage })));
const MessagesPage = lazy(() => import("@/pages/MessagesPage").then((m) => ({ default: m.MessagesPage })));
const NotificationsPage = lazy(() => import("@/pages/NotificationsPage").then((m) => ({ default: m.NotificationsPage })));
const LeaderboardPage = lazy(() => import("@/pages/LeaderboardPage").then((m) => ({ default: m.LeaderboardPage })));
const StatisticsPage = lazy(() => import("@/pages/StatisticsPage").then((m) => ({ default: m.StatisticsPage })));
const SettingsPage = lazy(() => import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function PageFallback() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 py-8">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-48 w-full rounded-2xl" />
    </div>
  );
}

export function App() {
  const initTheme = useThemeStore((s) => s.initTheme);
  const theme = useThemeStore((s) => s.theme);
  const initializeAuth = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initTheme();
    return initializeAuth();
  }, [initTheme, initializeAuth]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Public pages */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/u/:userId" element={<PublicPortfolioPage />} />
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

            {/* Full-screen authenticated in-app session room */}
            <Route element={<ProtectedRoute requireOnboarding />}>
              <Route path="/sessions/:sessionId/room" element={<SessionRoomPage />} />
            </Route>

            {/* Authenticated workspace */}
            <Route element={<ProtectedRoute requireOnboarding />}>
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/matches" element={<MatchesPage />} />
                <Route path="/students/:userId" element={<StudentProfilePage />} />
                <Route path="/connections" element={<ConnectionsPage />} />
                <Route path="/circles" element={<CirclesPage />} />
                <Route path="/circles/:circleId" element={<CircleDetailPage />} />
                <Route path="/sessions" element={<SessionsPage />} />
                <Route path="/sessions/:sessionId" element={<SessionDetailPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/statistics" element={<StatisticsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
        </BrowserRouter>
        <Toaster richColors position="top-right" theme={theme} />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
