import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { LangProvider } from "@/components/lang";
import { PinChangeOnly } from "@/components/pin-change-only";
import { supabase } from "@/integrations/supabase/client";
import { SIGN_IN_NOTICE_KEY, signInState } from "@/lib/pin-login";

export const Route = createFileRoute("/_authenticated")({
  // The session lives in the browser, so this check cannot run on the server.
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/login", search: { next: location.href } });
    // The database holds such a session back by itself; this only decides what to show.
    const state = signInState((await supabase.rpc("my_sign_in_state")).data);
    if (state === "session_ended" || state === "pin_expired") {
      // Kept for the sign-in page to explain; signing out re-runs this check without a session.
      window.sessionStorage.setItem(SIGN_IN_NOTICE_KEY, state);
      await supabase.auth.signOut({ scope: "local" });
      throw redirect({ to: "/login", search: { next: location.href } });
    }
    return { userId: data.user.id, pinChangeRequired: state === "pin_change_required" };
  },
  component: SignedIn,
});

function SignedIn() {
  const { pinChangeRequired, userId } = Route.useRouteContext();
  return (
    <LangProvider>
      {pinChangeRequired ? (
        <PinChangeOnly />
      ) : (
        <AppShell userId={userId}>
          <Outlet />
        </AppShell>
      )}
    </LangProvider>
  );
}
