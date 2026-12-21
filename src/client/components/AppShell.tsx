import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CalendarCheck, Flag, LayoutDashboard, LogOut, Menu, Settings, Target, Trophy, User, Users, Activity, X, ChevronsUpDown } from "lucide-react";
import { call, client } from "@/lib/api";
import { clearDrafts } from "@/lib/drafts";
import { useMe, useTeam } from "@/lib/session";
import { cn } from "@/lib/cn";
import { Logo } from "./Logo";
import { Avatar } from "./ui";
import { NotificationsButton } from "./Notifications";
import { SyncStatus } from "./SyncStatus";
import { clearOfflineCache, clearQueue, useOfflineQueue } from "@/lib/offline";

const main = [
  { to: "/app/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/app/milestones", label: "My milestones", Icon: Target },
  { to: "/app/team/activity", label: "Team activity", Icon: Activity },
  { to: "/app/team/leaderboard", label: "Leaderboard", Icon: Trophy },
  { to: "/app/topics", label: "Weekly topic", Icon: BookOpen },
  { to: "/app/team/review", label: "Weekly review", Icon: CalendarCheck },
  { to: "/app/profile", label: "My profile", Icon: User },
];
const admin = [
  { to: "/app/team", label: "Team & invites", Icon: Users, end: true },
  { to: "/app/admin/flags", label: "Flagged reports", Icon: Flag },
];

function NavItem({ to, label, Icon, end }: { to: string; label: string; Icon: typeof Target; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium transition-colors",
          isActive ? "bg-surface-2 text-ink" : "text-muted hover:bg-surface-2/70 hover:text-ink",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn("size-4", isActive ? "text-brand" : "")} />
          {label}
        </>
      )}
    </NavLink>
  );
}

function TeamSwitcher() {
  const me = useMe().data!;
  const { team, setTeamId } = useTeam();
  if (!team) return null;
  return (
    <label className="relative block">
      <span className="sr-only">Current team</span>
      <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center">
        <span className="flex size-6 items-center justify-center rounded-md bg-brand-soft text-[11px] font-semibold text-brand-ink">{team.name[0]?.toUpperCase()}</span>
      </span>
      <select
        value={team.id}
        onChange={(e) => setTeamId(e.target.value)}
        className="h-10 w-full appearance-none rounded-md border border-line bg-surface pr-8 pl-11 text-[13.5px] font-medium text-ink hover:bg-surface-2"
      >
        {me.teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute top-3 right-2.5 size-4 text-faint" />
    </label>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const me = useMe().data!;
  const { isAdmin } = useTeam();
  const qc = useQueryClient();
  const nav = useNavigate();
  const waiting = useOfflineQueue(me.user!.id).items.filter((i) => i.status === "pending").length;
  const logout = useMutation({
    mutationFn: () => call(client.auth.logout.$post()),
    onSuccess: async () => {
      await clearQueue(me.user!.id);
      clearOfflineCache();
      clearDrafts();
      qc.clear();
      nav("/login");
    },
  });
  return (
    <div className="flex h-full flex-col" onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
      <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {main.map((i) => (
          <NavItem key={i.to} {...i} />
        ))}
        {isAdmin && (
          <>
            <p className="px-2.5 pt-5 pb-1.5 text-xs font-medium text-faint">Admin</p>
            {admin.map((i) => (
              <NavItem key={i.to} {...i} />
            ))}
          </>
        )}
      </nav>
      <div className="space-y-1 border-t border-line p-3">
        <TeamSwitcher />
        <NavItem to="/app/settings" label="Settings" Icon={Settings} />
        <div className="flex items-center gap-2.5 rounded-md px-2.5 py-2">
          <Avatar name={me.user!.name} size={28} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{me.user!.name}</p>
            <p className="truncate text-xs text-muted">{me.user!.email}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (waiting && !window.confirm(`${waiting} offline ${waiting === 1 ? "entry hasn't" : "entries haven't"} synced yet. Logging out deletes ${waiting === 1 ? "it" : "them"}. Log out anyway?`)) return;
              logout.mutate();
            }}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

const mobileTabs = [
  { to: "/app/dashboard", label: "Today", Icon: LayoutDashboard },
  { to: "/app/milestones", label: "Milestones", Icon: Target },
  { to: "/app/team/activity", label: "Activity", Icon: Activity },
  { to: "/app/team/leaderboard", label: "Ranks", Icon: Trophy },
  { to: "/app/profile", label: "Profile", Icon: User },
];

export function AppShell({ children }: { children?: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  useEffect(() => setDrawer(false), [loc.pathname]);

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-5">
          <Logo />
        </div>
        <SidebarBody />
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-canvas/85 px-4 backdrop-blur lg:px-8">
        <div className="flex items-center gap-2 lg:hidden">
          <button type="button" onClick={() => setDrawer(true)} className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <Logo className="text-base" />
        </div>
        <div className="hidden lg:block" />
        <div className="flex items-center gap-2">
          <SyncStatus />
          <NotificationsButton />
        </div>
      </header>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <aside className="animate-rise absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col bg-surface">
            <div className="flex h-14 items-center justify-between px-4">
              <Logo className="text-base" />
              <button type="button" onClick={() => setDrawer(false)} className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <SidebarBody onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-16">
        <div key={loc.pathname} className="animate-rise">
          {children ?? <Outlet />}
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobileTabs.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === "/app/dashboard"} className={({ isActive }) => cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium", isActive ? "text-brand" : "text-muted")}>
            <Icon className="size-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
