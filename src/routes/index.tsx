import markAsset from "@/assets/winflux-mark.png.asset.json";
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
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          <img src={markAsset.url} alt="" width={40} height={40} className="size-10 shrink-0" />
          WinFlux
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-foreground">
          Every Lead. Every Action. Every Opportunity.
        </h1>
        <p className="mt-4 text-muted-foreground">
          The sales execution and intelligence system of Winstone Properties Ltd. Every customer
          contact ends with a next action, an owner and a deadline.
        </p>
        <div className="mt-8 flex min-h-9 flex-wrap items-center gap-3">
          {account.isPending ? null : account.data ? (
            <>
              <span className="min-w-0 truncate text-sm text-foreground">
                Signed in as {account.data}
              </span>
              <Button asChild>
                <Link to="/today">Open WinFlux</Link>
              </Button>
              <Button variant="outline" onClick={handleSignOut}>
                Sign out
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link to="/login">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
