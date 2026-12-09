import markAsset from "@/assets/winflux-mark.png.asset.json";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { BackButton, backFallback } from "@/components/back-button";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  BarChart3,
  CalendarCheck,
  CircleUserRound,
  Contact,
  FolderOpen,
  Languages,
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
import { useLang } from "@/components/lang";
import { supabase } from "@/integrations/supabase/client";
import { LANG_NAMES, type Lang } from "@/lib/i18n";

// The five modules. Management and configuration live inside the related module.
const PRIMARY = [
  { to: "/today", label: "nav.today", short: "nav.today", icon: CalendarCheck },
  { to: "/leads", label: "nav.leads", short: "nav.leads", icon: Users },
  { to: "/calls", label: "nav.calls", short: "nav.calls", icon: Phone },
  { to: "/intelligence", label: "nav.intelligence", short: "nav.insights", icon: BarChart3 },
  { to: "/command-center", label: "nav.command", short: "nav.commandShort", icon: LayoutDashboard },
] as const;

const MORE = [
  { to: "/profile", label: "nav.profile", icon: CircleUserRound },
  { to: "/roster", label: "nav.roster", icon: Contact },
  { to: "/team", label: "nav.team", icon: UsersRound },
  { to: "/files", label: "nav.files", icon: FolderOpen },
] as const;

// Navigation around every signed-in page: a bottom bar on phones, a side bar on wide screens.
export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { lang, setLang, t } = useLang();
  const otherLang: Lang = lang === "en" ? "bn" : "en";

  const pathname = useLocation({ select: (location) => location.pathname });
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
        {t("nav.skip")}
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-sidebar-border bg-sidebar p-4 md:flex">
        <Link
          to="/"
          className="flex items-center gap-2 px-2 text-lg font-semibold tracking-tight text-sidebar-foreground"
        >
          <img src={markAsset.url} alt="" width={28} height={28} className="size-7 shrink-0" />
          WinFlux
        </Link>
        <p className="mt-1 px-2 text-xs leading-snug text-muted-foreground">
          Every Lead. Every Action. Every Opportunity.
        </p>
        <nav aria-label={t("nav.main")} className="mt-6 grid gap-1">
          {PRIMARY.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2 text-sm text-sidebar-foreground outline-hidden hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary"
              activeProps={{ className: "bg-sidebar-accent font-medium", "aria-current": "page" }}
            >
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              {t(item.label)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-1 border-t border-sidebar-border pt-3">
          {MORE.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2 text-sm text-sidebar-foreground outline-hidden hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary"
              activeProps={{ className: "bg-sidebar-accent font-medium", "aria-current": "page" }}
            >
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              {t(item.label)}
            </Link>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setLang(otherLang)}
          lang={otherLang}
          aria-label={`${t("nav.language")}: ${LANG_NAMES[otherLang]}`}
          className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2 text-left text-sm text-sidebar-foreground outline-hidden hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Languages className="size-4 shrink-0" aria-hidden="true" />
          {LANG_NAMES[otherLang]}
        </button>
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2 text-left text-sm text-sidebar-foreground outline-hidden hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary"
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          {t("nav.signOut")}
        </button>
      </aside>

      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-background pl-4 pr-1 md:hidden">
        <Link
          to="/"
          className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground"
        >
          <img src={markAsset.url} alt="" width={28} height={28} className="size-7 shrink-0" />
          WinFlux
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("nav.menu")}
            className="flex size-11 items-center justify-center rounded-md text-foreground outline-hidden hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Menu className="size-5 shrink-0" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="bottom" className="w-56">
            {MORE.map((item) => (
              <DropdownMenuItem key={item.to} asChild>
                <Link to={item.to}>
                  <item.icon aria-hidden="true" />
                  {t(item.label)}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setLang(otherLang)} lang={otherLang}>
              <Languages aria-hidden="true" />
              {LANG_NAMES[otherLang]}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={signOut}>
              <LogOut aria-hidden="true" />
              {t("nav.signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div id="app-content" className="pb-24 md:pb-0 md:pl-56">
        <div className="px-4 pt-3">
          <BackButton label={t("nav.back")} fallback={backFallback(pathname)} />
        </div>
        {children}
      </div>

      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PRIMARY.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            aria-label={t(item.label)}
            className="group flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-xs text-muted-foreground outline-hidden focus-visible:bg-accent"
            activeProps={{ className: "font-semibold text-foreground", "aria-current": "page" }}
          >
            <span className="flex h-7 w-12 items-center justify-center rounded-full group-aria-[current=page]:bg-primary group-aria-[current=page]:text-primary-foreground">
              <item.icon className="size-5 shrink-0" aria-hidden="true" />
            </span>
            <span className="max-w-full truncate">{t(item.short)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
