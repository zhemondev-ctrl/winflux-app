import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MessageKey } from "@/lib/i18n";
import { pinProblem, type PinCode } from "@/lib/pin-login";
import { changeMyPin } from "@/lib/pin-login.functions";

const PROBLEM: Partial<Record<PinCode, MessageKey>> = {
  invalid: "profile.pinWrong",
  locked: "profile.pinLocked",
  weak_pin: "profile.pinWeak",
  expired: "profile.pinExpired",
  session_ended: "profile.pinSessionEnded",
};

// The signed-in person replaces their own PIN; the database checks the current one.
export function ChangePin({ mustChange, onDone }: { mustChange: boolean; onDone?: () => void }) {
  const { t } = useLang();
  const queryClient = useQueryClient();
  const change = useServerFn(changeMyPin);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 6);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!/^[0-9]{6}$/.test(current)) return setError(t("profile.pinWrong"));
    if (pinProblem(next) !== null || next === current) return setError(t("profile.pinWeak"));
    setBusy(true);
    setError(null);
    try {
      const result = await change({ data: { current, next } });
      if (!result.ok) return setError(t(PROBLEM[result.code] ?? "profile.pinFailed"));
      setCurrent("");
      setNext("");
      toast.success(t("profile.pinSaved"));
      await queryClient.invalidateQueries({ queryKey: ["agent-logins"] });
      onDone?.();
    } catch {
      setError(t("profile.pinFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby="pin-title"
      className="mt-4 grid gap-3 rounded-2xl border border-border bg-card p-4"
    >
      <h2 id="pin-title" className="text-sm font-semibold text-foreground">
        {t("profile.pinTitle")}
      </h2>
      {mustChange ? (
        <p role="note" className="rounded-md bg-muted p-3 text-sm font-medium text-foreground">
          {t("profile.pinMust")}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="pin-current">{t("profile.pinCurrent")}</Label>
          <Input
            id="pin-current"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(digits(event.target.value))}
            className="h-11 tracking-widest"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pin-next">{t("profile.pinNew")}</Label>
          <Input
            id="pin-next"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(digits(event.target.value))}
            className="h-11 tracking-widest"
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-11 sm:justify-self-start" disabled={busy}>
        {t("profile.pinSave")}
      </Button>
    </form>
  );
}
