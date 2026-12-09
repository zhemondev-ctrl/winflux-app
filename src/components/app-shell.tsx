import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  BarChart3,
  CalendarCheck,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Phone,
  Users,
  UsersRound,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";

// The five modules. Management and configuration live inside the related module.
const PRIMARY = [
  { to: "/today", label: "Today", short: "Today", icon: CalendarCheck },
  { to: "/leads", label: "Leads", short: "Leads", icon: Users },
  { to: "/calls", label: "Calls", short: "Calls", icon: Phone },
  { to: "/intelligence", label: "Intelligence", short: "Insights", icon: BarChart3 },
  { to: "/command-center", label: "Command Center", short: "Command", icon: LayoutDashboard },
] as const;

const MORE = [
  { to: "/team", label: "Team", icon: UsersRound },
  { to: "/files", label: "Your files", icon: FolderOpen },
] as const;

// Navigation around every signed-in page: a bottom bar on phones, a side bar on wide screens.
export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#app-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-sidebar-border bg-sidebar p-4 md:flex">
        <Link to="/" className="px-2 text-lg font-semibold tracking-tight text-sidebar-foreground">
          WinFlux
        </Link>
        <nav aria-label="Main" className="mt-6 grid gap-1">
          {PRIMARY.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-md px-2 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
              activeProps={{ className: "bg-sidebar-accent font-medium", "aria-current": "page" }}
            >
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-1 border-t border-sidebar-border pt-3">
          {MORE.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-md px-2 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
              activeProps={{ className: "bg-sidebar-accent font-medium", "aria-current": "page" }}
            >
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-3 rounded-md px-2 py-2 text-left text-sm text-sidebar-foreground hover:bg-sidebar-accent"
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          Sign out
        </button>
      </aside>

      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-background pl-4 pr-1 md:hidden">
        <Link to="/" className="text-base font-semibold tracking-tight text-foreground">
          WinFlux
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Menu"
            className="flex size-11 items-center justify-center rounded-md text-foreground outline-hidden hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Menu className="size-5 shrink-0" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="bottom" className="w-48">
            {MORE.map((item) => (
              <DropdownMenuItem key={item.to} asChild>
                <Link to={item.to}>
                  <item.icon aria-hidden="true" />
                  {item.label}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={signOut}>
              <LogOut aria-hidden="true" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div id="app-content" className="pb-20 md:pb-0 md:pl-56">
        {children}
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PRIMARY.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            aria-label={item.label}
            className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] text-muted-foreground"
            activeProps={{ className: "font-semibold text-foreground", "aria-current": "page" }}
          >
            <item.icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">{item.short}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
