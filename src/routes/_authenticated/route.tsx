import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { LangProvider } from "@/components/lang";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  // The session lives in the browser, so this check cannot run on the server.
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/login", search: { next: location.href } });
    return { userId: data.user.id };
  },
  component: () => (
    <LangProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </LangProvider>
  ),
});
