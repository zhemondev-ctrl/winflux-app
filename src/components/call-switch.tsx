import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PhoneCall, PhoneOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CALL_HEARTBEAT_MS, callState, heartbeatAllowed, type CallSignal } from "@/lib/profile";
import { callSignalsQuery } from "@/lib/profile.queries";

const STARTED_KEY = "winflux-call-started";

// The signed-in person's own call status and the two actions that change it. The database stamps
// each signal with the account and the server time; nothing here is taken from tapping a number.
function useMyCall(userId: string) {
  const queryClient = useQueryClient();
  const signals = useQuery(callSignalsQuery());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const send = useMutation({
    mutationFn: async (state: CallSignal["state"]) => {
      const { error } = await supabase.rpc("call_signal_report", { p_state: state });
      if (error) throw error;
      return state;
    },
    onSuccess: (state) => {
      queryClient.setQueryData(
        callSignalsQuery().queryKey,
        (prev: Record<string, CallSignal> | undefined) => ({
          ...prev,
          [userId]: { state, reportedAt: new Date().toISOString() },
        }),
      );
      setNow(Date.now());
    },
  });
  const onCall = callState(signals.data?.[userId] ?? null, new Date(now)) === "on_call";
  return { onCall, send, now };
}

// Keeps an "on a call" status alive while the app is open, and shows a bar to end it from any page.
export function CallHeartbeat({ userId }: { userId: string }) {
  const { t } = useLang();
  const { onCall, send } = useMyCall(userId);
  const { mutate } = send;
  useEffect(() => {
    if (!onCall) return;
    const timer = window.setInterval(() => {
      const started = Number(window.localStorage.getItem(STARTED_KEY));
      // A call nobody ended stops being renewed, so the status falls back to unknown by itself.
      if (heartbeatAllowed(started, Date.now())) mutate("on_call");
    }, CALL_HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [onCall, mutate]);
  if (!onCall) return null;
  return (
    <div
      role="status"
      className="sticky top-14 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-primary px-4 py-2 text-primary-foreground shadow-md md:top-0"
    >
      <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-ink" aria-hidden="true" />
        <span className="min-w-0 truncate">{t("call.onNow")}</span>
      </p>
      <Button
        type="button"
        size="sm"
        disabled={send.isPending}
        onClick={() => endCall(mutate, t("call.failed"))}
        className="h-10 shrink-0 rounded-xl bg-ink text-ink-foreground hover:bg-ink/90"
      >
        <PhoneOff aria-hidden="true" />
        {t("call.end")}
      </Button>
    </div>
  );
}

function endCall(
  mutate: (state: CallSignal["state"], o: { onError: () => void }) => void,
  failed: string,
) {
  window.localStorage.removeItem(STARTED_KEY);
  mutate("idle", { onError: () => toast.error(failed) });
}

// The big Start call / End call button on Today.
export function CallSwitch({ userId }: { userId: string }) {
  const { t } = useLang();
  const { onCall, send } = useMyCall(userId);
  return (
    <section
      aria-labelledby="call-switch-title"
      className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs"
    >
      <div className="min-w-0">
        <h2 id="call-switch-title" className="text-sm font-semibold text-foreground">
          {t(onCall ? "call.onNow" : "call.title")}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("call.hint")}</p>
      </div>
      {onCall ? (
        <Button
          type="button"
          variant="destructive"
          disabled={send.isPending}
          onClick={() => endCall(send.mutate, t("call.failed"))}
          className="h-12 shrink-0 rounded-xl px-4 text-base font-semibold"
        >
          <PhoneOff aria-hidden="true" />
          {t("call.end")}
        </Button>
      ) : (
        <Button
          type="button"
          disabled={send.isPending}
          onClick={() => {
            window.localStorage.setItem(STARTED_KEY, String(Date.now()));
            send.mutate("on_call", { onError: () => toast.error(t("call.failed")) });
          }}
          className="h-12 shrink-0 rounded-xl px-4 text-base font-semibold shadow-md shadow-primary/25"
        >
          <PhoneCall aria-hidden="true" />
          {t("call.start")}
        </Button>
      )}
    </section>
  );
}
