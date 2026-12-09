import { ArrowRight } from "lucide-react";
import { BrandPanel } from "@/components/brand-panel";
import { MaskedEmail } from "@/components/masked-email";
import { SiteFooter } from "@/components/site-footer";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WinFlux" },
      {
        name: "description",
        content:
          "Sales execution and intelligence for Winstone Properties Ltd. Every lead, every action, every opportunity.",
      },
      { property: "og:title", content: "WinFlux" },
      {
        property: "og:description",
        content:
          "Sales execution and intelligence for Winstone Properties Ltd. Every lead, every action, every opportunity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Runs in the browser only: the session is not available while the page is server-rendered.
  const account = useQuery({
    queryKey: ["current-account"],
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user.email ?? null,
  });

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <BrandPanel heading />
      <div className="relative -mt-8 flex items-start justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:py-10">
        <div className="w-full max-w-md">
          <div className="rounded-3xl border border-border bg-card p-6 shadow-xl shadow-ink/10 sm:p-8">
            <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              Winstone Properties Ltd.
            </p>
            <p className="mt-3 text-lg leading-relaxed text-foreground">
              The sales execution and intelligence system of Winstone Properties Ltd. Every customer
              contact ends with a next action, an owner and a deadline.
            </p>
            <div className="mt-6 grid min-h-12 gap-3">
              {account.isPending ? null : account.data ? (
                <>
                  <Button
                    asChild
                    className="h-12 rounded-xl text-base font-semibold shadow-md shadow-primary/25"
                  >
                    <Link to="/today">
                      Open WinFlux
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button variant="outline" className="h-12 rounded-xl" onClick={handleSignOut}>
                    Sign out
                  </Button>
                  <p className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 text-sm text-muted-foreground">
                    Signed in as <MaskedEmail email={account.data} />
                  </p>
                </>
              ) : (
                <Button
                  asChild
                  className="h-12 rounded-xl text-base font-semibold shadow-md shadow-primary/25"
                >
                  <Link to="/login">
                    Sign in
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
          <SiteFooter className="mt-8" />
        </div>
      </div>
    </main>
  );
}
