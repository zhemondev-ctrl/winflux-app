import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { loginIdProblem, PIN_MESSAGES } from "@/lib/pin-login";
import { pinSignIn } from "@/lib/pin-login.functions";

// Employee ID + masked PIN. `next` is an already validated local path to go to once signed in.
export function PinSignIn({ next }: { next: string }) {
  const signIn = useServerFn(pinSignIn);
  const [loginId, setLoginId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem =
      loginIdProblem(loginId) ?? (/^[0-9]{6}$/.test(pin) ? null : PIN_MESSAGES.invalid);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const result = await signIn({ data: { loginId, pin } });
      setPin("");
      if (!result.ok) return setError(PIN_MESSAGES[result.code]);
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (sessionError) return setError(PIN_MESSAGES.failed);
      // A starting PIN opens only the PIN change, which the signed-in pages show before anything else.
      window.location.assign(result.mustChange && next === "/" ? "/today" : next);
    } catch {
      setError(PIN_MESSAGES.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="pin-sign-in-title">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="pin-sign-in-title" className="text-sm font-semibold text-foreground">
            Employee ID and PIN
          </h2>
          <p className="text-xs text-muted-foreground">
            For team members with an ID from their manager.
          </p>
        </div>
      </div>
      <form onSubmit={submit} className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="pin-login-id">Employee ID</Label>
          <Input
            id="pin-login-id"
            value={loginId}
            onChange={(event) => setLoginId(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            maxLength={12}
            disabled={busy}
            className="h-12 rounded-xl"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pin-login-pin">PIN</Label>
          <Input
            id="pin-login-pin"
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
            autoComplete="current-password"
            disabled={busy}
            className="h-12 rounded-xl tracking-[0.4em]"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          className="h-12 rounded-xl text-base font-semibold shadow-md shadow-primary/25"
          disabled={busy}
        >
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </section>
  );
}
