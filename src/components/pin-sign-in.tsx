import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { loginIdProblem, PIN_LOGIN_ENABLED, PIN_MESSAGES } from "@/lib/pin-login";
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
      window.location.assign(result.mustChange ? "/profile" : next);
    } catch {
      setError(PIN_MESSAGES.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-6 border-t border-border pt-4">
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-foreground">
        Employee ID and PIN
      </summary>
      {!PIN_LOGIN_ENABLED ? (
        <p role="note" className="mb-3 rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {PIN_MESSAGES.not_enabled} Use the buttons above for now.
        </p>
      ) : null}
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
            disabled={!PIN_LOGIN_ENABLED || busy}
            className="h-11"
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
            disabled={!PIN_LOGIN_ENABLED || busy}
            className="h-11 tracking-widest"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="h-11" disabled={!PIN_LOGIN_ENABLED || busy}>
          Sign in
        </Button>
      </form>
    </details>
  );
}
