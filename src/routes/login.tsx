import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { BackButton } from "@/components/back-button";
import { BrandPanel } from "@/components/brand-panel";
import { SiteFooter } from "@/components/site-footer";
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
      {
        name: "description",
        content: "Sign in to WinFlux with Google or your Employee ID and PIN.",
      },
      { property: "og:title", content: "Sign in — WinFlux" },
      {
        property: "og:description",
        content: "Sign in to WinFlux with Google or your Employee ID and PIN.",
      },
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
      <BrandPanel top={<BackButton label="Back" fallback="/" />} />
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
          <SiteFooter className="mt-8" />
        </div>
      </div>
    </main>
  );
}
