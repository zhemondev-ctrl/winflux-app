import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

const scopeLabels: Record<string, string> = {
  openid: "Confirm who you are",
  profile: "Share your basic profile",
  email: "Share your email address",
};

function shell(children: React.ReactNode) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 shadow-sm">
        {children}
      </div>
    </main>
  );
}

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // SSR has no localStorage session and would redirect signed-in users.
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "",
  }),
  loaderDeps: ({ search }) => ({ authorizationId: search.authorization_id }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id)
      throw new Error("This connection link is missing its request ID.");
    const { data } = await supabase.auth.getSession();
    const next = location.pathname + location.searchStr;
    if (!data.session) throw redirect({ to: "/login", search: { next } });
  },
  loader: async ({ deps }) => {
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(deps.authorizationId);
    if (error) throw error;
    if (!data) throw new Error("This connection request could not be found.");
    // Already approved earlier: the server sends the user straight back to the client.
    if (!("client" in data)) throw redirect({ href: data.redirect_url });
    return data;
  },
  head: () => ({
    meta: [{ title: "Connect an assistant — WinFlux" }, { name: "robots", content: "noindex" }],
  }),
  component: Consent,
  errorComponent: ConsentError,
});

function ConsentError({ error }: ErrorComponentProps) {
  return shell(
    <>
      <h1 className="text-xl font-semibold tracking-tight text-foreground">
        This connection request can't be opened
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        It may have expired or already been used. Start the connection again from your assistant.
      </p>
      <p className="mt-4 text-xs text-muted-foreground">
        {error instanceof Error ? error.message : String(error)}
      </p>
    </>,
  );
}

function Consent() {
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientName = details.client.name || "An assistant";
  const scopes = details.scope.split(" ").filter(Boolean);

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorization_id)
      : await supabase.auth.oauth.denyAuthorization(authorization_id);
    if (error || !data?.redirect_url) {
      setBusy(false);
      setError(
        approve
          ? "The connection couldn't be approved. Please try again."
          : "The connection couldn't be cancelled. Please try again.",
      );
      return;
    }
    window.location.href = data.redirect_url;
  }

  async function switchAccount() {
    await supabase.auth.signOut();
    window.location.reload();
  }

  return shell(
    <>
      <h1 className="text-xl font-semibold tracking-tight text-foreground">
        Connect {clientName} to WinFlux
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This lets {clientName} use this app as you. It will be able to call this app's enabled tools
        while you are signed in.
      </p>

      <dl className="mt-6 space-y-3 rounded-lg bg-muted p-4 text-sm">
        <div>
          <dt className="text-muted-foreground">Signed in as</dt>
          <dd className="flex items-center justify-between gap-3 font-medium text-foreground">
            <span className="min-w-0 truncate">{details.user.email}</span>
            <button
              type="button"
              onClick={switchAccount}
              disabled={busy}
              className="shrink-0 text-xs font-normal text-muted-foreground underline underline-offset-4"
            >
              Switch account
            </button>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Sends you back to</dt>
          <dd className="break-all font-medium text-foreground">{details.redirect_uri}</dd>
        </div>
      </dl>

      {scopes.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-foreground">
          {scopes.map((scope) => (
            <li key={scope}>{scopeLabels[scope] ?? `Additional permission requested: ${scope}`}</li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        This does not bypass this app's permissions or backend policies.
      </p>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
        <Button className="sm:flex-1" disabled={busy} onClick={() => decide(true)}>
          Approve
        </Button>
        <Button
          variant="outline"
          className="sm:flex-1"
          disabled={busy}
          onClick={() => decide(false)}
        >
          Cancel connection
        </Button>
      </div>
    </>,
  );
}
