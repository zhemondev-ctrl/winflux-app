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
import { CallHeartbeat } from "@/components/call-switch";
import { useLang } from "@/components/lang";
import { SiteFooter } from "@/components/site-footer";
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
export function AppShell({ userId, children }: { userId: string; children: ReactNode }) {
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
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar p-4 md:flex">
        <Link
          to="/"
          className="flex items-center gap-2 px-2 text-lg font-semibold tracking-tight text-sidebar-foreground"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink-foreground">
            <img src={markAsset.url} alt="" width={24} height={24} className="size-6" />
          </span>
          WinFlux
        </Link>
        <p className="mt-2 px-2 text-xs leading-snug text-sidebar-foreground/60">
          Every Lead. Every Action. Every Opportunity.
        </p>
        <nav aria-label={t("nav.main")} className="mt-6 grid gap-1">
          {PRIMARY.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm text-sidebar-foreground/85 outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-primary"
              activeProps={{
                className:
                  "bg-sidebar-primary! font-semibold text-sidebar-primary-foreground! shadow-md",
                "aria-current": "page",
              }}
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
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm text-sidebar-foreground/85 outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-primary"
              activeProps={{
                className:
                  "bg-sidebar-primary! font-semibold text-sidebar-primary-foreground! shadow-md",
                "aria-current": "page",
              }}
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
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-sidebar-foreground/85 outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Languages className="size-4 shrink-0" aria-hidden="true" />
          {LANG_NAMES[otherLang]}
        </button>
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-sidebar-foreground/85 outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-primary"
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          {t("nav.signOut")}
        </button>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink pl-4 pr-1 text-ink-foreground shadow-md md:hidden">
        <Link to="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink-foreground">
            <img src={markAsset.url} alt="" width={24} height={24} className="size-6" />
          </span>
          WinFlux
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("nav.menu")}
            className="flex size-11 items-center justify-center rounded-xl text-ink-foreground outline-hidden hover:bg-ink-foreground/10 focus-visible:ring-2 focus-visible:ring-primary"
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

      <div
        id="app-content"
        className="flex min-h-[calc(100vh-3.5rem)] flex-col pb-24 has-[[data-floating-action]]:pb-40 sm:has-[[data-floating-action]]:pb-24 md:min-h-screen md:pb-0! md:pl-60"
      >
        <CallHeartbeat userId={userId} />
        <div className="mx-auto w-full max-w-5xl px-4 pt-3 md:px-8 md:pt-6">
          <BackButton label={t("nav.back")} fallback={backFallback(pathname)} />
        </div>
        <div className="flex-1">{children}</div>
        <SiteFooter className="px-4 py-6" />
      </div>

      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_color-mix(in_oklab,var(--ink)_25%,transparent)] backdrop-blur-md md:hidden"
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
