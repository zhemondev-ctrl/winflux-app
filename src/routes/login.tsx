import { createFileRoute, redirect } from "@tanstack/react-router";
import { ListChecks, PhoneCall, ShieldCheck, TrendingUp } from "lucide-react";
import { useState } from "react";
import markAsset from "@/assets/winflux-mark.png.asset.json";
import { BackButton } from "@/components/back-button";
import { PinSignIn } from "@/components/pin-sign-in";
import { SignInButtons } from "@/components/sign-in-buttons";
import { supabase } from "@/integrations/supabase/client";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { SIGN_IN_NOTICE_KEY, SIGN_IN_NOTICES, signInState } from "@/lib/pin-login";

export const Route = createFileRoute("/login")({
  // The session lives in the browser, so the signed-in check cannot run on the server.
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s["next"] === "string" ? { next: s["next"] } : {},
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ href: oauthReturnPath(search.next) });
  },
  head: () => ({
    meta: [
      { title: "Sign in — WinFlux" },
      { name: "description", content: "Sign in to WinFlux with Google or your Employee ID and PIN." },
      { property: "og:title", content: "Sign in — WinFlux" },
      { property: "og:description", content: "Sign in to WinFlux with Google or your Employee ID and PIN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Login,
});

function Login() {
  const { next } = Route.useSearch();
  // Why the person was just signed out (PIN reset or expired starting PIN), shown once.
  const [notice] = useState(() => {
    const state = signInState(window.sessionStorage.getItem(SIGN_IN_NOTICE_KEY));
    window.sessionStorage.removeItem(SIGN_IN_NOTICE_KEY);
    return state === "pin_expired" || state === "session_ended" ? state : null;
  });
  const target = oauthReturnPath(next);
  const connecting = target.startsWith("/.lovable/oauth/consent");

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <BrandPanel />
      <div className="relative -mt-8 flex items-start justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:py-10">
        <div className="w-full max-w-md">
          <div className="hidden lg:block">
            <BackButton label="Back" fallback="/" />
          </div>
          <div className="rounded-3xl border border-border bg-card p-6 shadow-xl shadow-ink/10 sm:p-8 lg:mt-4">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h1>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              {connecting
                ? "Sign in to continue connecting your assistant to WinFlux."
                : "Sign in to WinFlux to continue."}
            </p>
            {notice ? (
              <p
                role="alert"
                className="mb-6 rounded-xl border border-border bg-muted p-3 text-sm font-medium text-foreground"
              >
                {SIGN_IN_NOTICES[notice]}
              </p>
            ) : null}
            <PinSignIn next={target} />
            <div className="my-6 flex items-center gap-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
            <SignInButtons next={target} />
          </div>
          <p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
            Your PIN is never shown or stored in readable form.
          </p>
        </div>
      </div>
    </main>
  );
}

const HIGHLIGHTS = [
  { icon: ListChecks, text: "Today's work, in the right order" },
  { icon: PhoneCall, text: "Every call ends with a next step" },
  { icon: TrendingUp, text: "No lead left without a follow-up" },
];

// Deep teal brand band: a short header on phones, a full side panel on wide screens.
function BrandPanel() {
  return (
    <div className="relative overflow-hidden bg-ink px-5 pt-5 pb-16 text-ink-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-primary/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 size-72 rounded-full bg-spark/20 blur-3xl"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 400 200"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 w-full text-primary/40"
      >
        <path
          d="M0 180 C 90 170, 130 110, 200 120 S 310 60, 400 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M0 198 C 110 190, 150 150, 220 150 S 330 110, 400 70"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          opacity="0.5"
        />
      </svg>
      <div className="relative lg:hidden">
        <BackButton label="Back" fallback="/" />
      </div>
      <div className="relative mt-6 flex items-center gap-3 lg:mt-0">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-ink-foreground shadow-lg">
          <img src={markAsset.url} alt="" width={32} height={32} className="size-8" />
        </span>
        <div className="min-w-0">
          <p className="text-2xl font-semibold tracking-tight">WinFlux</p>
          <p className="text-sm text-ink-foreground/70 lg:hidden">Every lead gets a next step.</p>
        </div>
      </div>
      <div className="relative hidden lg:block">
        <p className="max-w-sm text-4xl leading-tight font-semibold tracking-tight">
          Every lead gets a <span className="text-spark">next step</span>.
        </p>
        <ul className="mt-8 grid gap-4">
          {HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm text-ink-foreground/85">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink-foreground/10 text-primary">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <p className="relative hidden text-xs text-ink-foreground/60 lg:block">Today · Leads · Calls · Intelligence · Command Center</p>
    </div>
  );
}
