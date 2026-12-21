import { lazy, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useMe, TeamProvider, useTeam } from "./lib/session";
import { applyTheme } from "./lib/theme";
import { AppShell } from "./components/AppShell";
import { Spinner } from "./components/ui";
import { Landing } from "./pages/Landing";
import { Login, Signup, ForgotPassword, ResetPassword } from "./pages/auth/Auth";
import { Invite } from "./pages/auth/Invite";
import { NotFound } from "./pages/NotFound";

const Dashboard = lazy(() => import("./pages/app/Dashboard"));
const Milestones = lazy(() => import("./pages/app/Milestones"));
const MilestoneDetail = lazy(() => import("./pages/app/MilestoneDetail"));
const TeamActivity = lazy(() => import("./pages/app/TeamActivity"));
const Leaderboard = lazy(() => import("./pages/app/Leaderboard"));
const Review = lazy(() => import("./pages/app/Review"));
const Team = lazy(() => import("./pages/app/Team"));
const Profile = lazy(() => import("./pages/app/Profile"));
const Settings = lazy(() => import("./pages/app/Settings"));
const Flags = lazy(() => import("./pages/app/Flags"));
const Welcome = lazy(() => import("./pages/app/Welcome"));
const Topics = lazy(() => import("./pages/app/Topics"));

function FullPageSpinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-muted">
      <Spinner className="size-5" />
    </div>
  );
}

/** Logged-in area. Redirects to /login, and to onboarding when the user has no team. */
function Protected() {
  const { data, isLoading } = useMe();
  const loc = useLocation();
  useEffect(() => {
    if (data?.user?.theme) applyTheme(data.user.theme);
  }, [data?.user?.theme]);
  if (isLoading) return <FullPageSpinner />;
  if (!data) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return (
    <TeamProvider me={data}>
      <AppShell>
        <Suspense fallback={<FullPageSpinner />}>
          <NeedsTeam />
        </Suspense>
      </AppShell>
    </TeamProvider>
  );
}

function NeedsTeam() {
  const { team } = useTeam();
  const loc = useLocation();
  const allowedWithoutTeam = ["/app/welcome", "/app/settings"].some((p) => loc.pathname.startsWith(p));
  if (!team && !allowedWithoutTeam) return <Navigate to="/app/welcome" replace />;
  return <Outlet />;
}

function AdminOnly() {
  const { isAdmin } = useTeam();
  if (!isAdmin) return <Navigate to="/app/dashboard" replace />;
  return <Outlet />;
}

/** Login/signup pages bounce signed-in users into the app. */
function GuestOnly() {
  const { data, isLoading } = useMe();
  const loc = useLocation();
  if (isLoading) return <FullPageSpinner />;
  if (data) {
    const next = new URLSearchParams(loc.search).get("next");
    return <Navigate to={next && /^\/(app|invite)\//.test(next) ? next : "/app/dashboard"} replace />;
  }
  return <Outlet />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Route>
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/invite/:token" element={<Invite />} />
      <Route path="/app" element={<Protected />}>
        <Route index element={<Navigate to="/app/dashboard" replace />} />
        <Route path="welcome" element={<Welcome />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="milestones" element={<Milestones />} />
        <Route path="milestones/:id" element={<MilestoneDetail />} />
        <Route path="team/activity" element={<TeamActivity />} />
        <Route path="team/leaderboard" element={<Leaderboard />} />
        <Route path="team/review" element={<Review />} />
        <Route path="topics" element={<Topics />} />
        <Route path="topics/:id" element={<Topics />} />
        <Route path="members/:userId" element={<Profile />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route element={<AdminOnly />}>
          <Route path="team" element={<Team />} />
          <Route path="admin/flags" element={<Flags />} />
        </Route>
        <Route path="*" element={<NotFound inApp />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
