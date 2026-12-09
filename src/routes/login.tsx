import { createFileRoute, redirect } from "@tanstack/react-router";
import { PinSignIn } from "@/components/pin-sign-in";
import { SignInButtons } from "@/components/sign-in-buttons";
import { supabase } from "@/integrations/supabase/client";
import { oauthReturnPath } from "@/lib/oauth-return-path";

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
      { name: "description", content: "Sign in to WinFlux with Google or Lovable." },
      { property: "og:title", content: "Sign in — WinFlux" },
      { property: "og:description", content: "Sign in to WinFlux with Google or Lovable." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Login,
});

function Login() {
  const { next } = Route.useSearch();
  const target = oauthReturnPath(next);
  const connecting = target.startsWith("/.lovable/oauth/consent");

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Sign in</h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">
          {connecting
            ? "Sign in to continue connecting your assistant to WinFlux."
            : "Sign in to WinFlux to continue."}
        </p>
        <SignInButtons next={target} />
        <PinSignIn next={target} />
      </div>
    </main>
  );
}
