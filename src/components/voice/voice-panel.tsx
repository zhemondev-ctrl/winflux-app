import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Send } from "lucide-react";
import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { LEAD_ERROR_MESSAGES } from "@/lib/leads";
import { assignLead } from "@/lib/leads.functions";
import { openLeadNamesQuery, orgMembersQuery } from "@/lib/leads.queries";
import { translate, type Vars } from "@/lib/i18n";
import {
  parseIntent,
  respond,
  type DueLead,
  type Intent,
  type Pending,
  type Reply,
  type VoiceLead,
  type VoiceMember,
} from "@/lib/voice-commands";
import { cn } from "@/lib/utils";
import { speak, stopSpeaking, usePushToTalk, useVoiceFor } from "./use-speech";

const SPEAK_KEY = "winflux.speak";
type Line = { id: number; who: "you" | "app"; text: string };

// Voice and typed requests on Today. It reads the person's real due work, and for managers it
// prepares a lead assignment that only happens after a separate confirmation.
export function VoicePanel({
  isManager,
  myLeads,
}: {
  isManager: boolean;
  myLeads: DueLead[] | null;
}) {
  const { lang, t } = useLang();
  const queryClient = useQueryClient();
  const assign = useServerFn(assignLead);
  const members = useQuery({ ...orgMembersQuery(), enabled: isManager });
  const openLeads = useQuery({ ...openLeadNamesQuery(), enabled: isManager });

  const [pending, setPending] = useState<Pending | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [speakOn, setSpeakOn] = useState(() => {
    try {
      return window.localStorage.getItem(SPEAK_KEY) === "1";
    } catch {
      return false;
    }
  });
  const nextId = useRef(1);
  const voiceAvailable = useVoiceFor(lang);
  const canSpeak = voiceAvailable !== false;

  function add(who: Line["who"], text: string) {
    setLines((current) => [...current, { id: nextId.current++, who, text }].slice(-6));
  }
  function answer(replies: Reply[]) {
    const text = replies.map((reply) => translate(lang, reply.key, reply.vars)).join(" ");
    if (text === "") return;
    add("app", text);
    if (speakOn && canSpeak) speak(text, lang);
  }

  // The change goes through the same server operation as the lead page, which lets the database
  // decide whether this person may assign; the lead is then read back to confirm it.
  async function runAssign(lead: VoiceLead, member: VoiceMember) {
    setBusy(true);
    const names: Vars = { lead: lead.full_name, member: member.display_name };
    try {
      const result = await assign({ data: { leadId: lead.id, assigneeId: member.user_id } });
      if (!result.ok) {
        answer([{ key: "reply.assignFailed", vars: { reason: LEAD_ERROR_MESSAGES[result.code] } }]);
        return;
      }
      const { data } = await supabase
        .from("leads")
        .select("assigned_to")
        .eq("id", lead.id)
        .maybeSingle();
      answer([
        {
          key: data?.assigned_to === member.user_id ? "reply.assigned" : "reply.assignUnverified",
          vars: names,
        },
      ]);
    } catch {
      answer([{ key: "reply.assignFailed", vars: { reason: LEAD_ERROR_MESSAGES.failed } }]);
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      setBusy(false);
    }
  }

  function handle(intent: Intent) {
    if (busy) return;
    const result = respond(pending, intent, {
      lang,
      now: Date.now(),
      isManager,
      myLeads,
      openLeads: openLeads.data ?? null,
      members: members.data?.filter((member) => member.active) ?? null,
    });
    setPending(result.pending);
    answer(result.replies);
    if (result.assign) void runAssign(result.assign.lead, result.assign.member);
  }
  function submit(text: string) {
    const said = text.trim();
    if (said === "") return;
    add("you", said);
    handle(parseIntent(said));
  }

  const talk = usePushToTalk(lang, submit, (reason) =>
    add(
      "app",
      reason === ""
        ? t("voice.nothingHeard")
        : reason === "not-allowed" || reason === "service-not-allowed"
          ? t("voice.micBlocked")
          : t("voice.micError", { reason }),
    ),
  );

  // Count down a waiting confirmation and drop it when its time is up.
  const expiresAt = pending?.step === "confirm" ? pending.expiresAt : null;
  useEffect(() => {
    if (expiresAt === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() > expiresAt) {
        setPending(null);
        setLines((current) =>
          [
            ...current,
            { id: nextId.current++, who: "app" as const, text: translate(lang, "reply.expired") },
          ].slice(-6),
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, lang]);
  useEffect(() => stopSpeaking, []);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit(typed);
    setTyped("");
  }
  const choices =
    pending?.step === "pick_lead"
      ? pending.leads.map((lead) => `${lead.full_name} · ${lead.phone_e164}`)
      : pending?.step === "pick_member"
        ? pending.members.map((member) => member.display_name)
        : [];

  return (
    <section
      aria-labelledby="voice-title"
      className="mt-5 rounded-2xl border border-border bg-card p-4"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 id="voice-title" className="truncate text-sm font-semibold text-foreground">
          {t("voice.title")}
        </h2>
        <label className="flex min-h-11 shrink-0 items-center gap-2 text-xs text-muted-foreground">
          {t("voice.speak")}
          <Switch
            checked={speakOn && canSpeak}
            disabled={!canSpeak}
            onCheckedChange={(on) => {
              setSpeakOn(on);
              if (!on) stopSpeaking();
              try {
                window.localStorage.setItem(SPEAK_KEY, on ? "1" : "0");
              } catch {
                // The choice still holds for this visit.
              }
            }}
          />
        </label>
      </div>
      {!canSpeak ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("voice.speakUnavailable")}
        </p>
      ) : null}

      <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <button
          type="button"
          disabled={!talk.supported || busy}
          aria-pressed={talk.listening}
          aria-label={t(talk.listening ? "voice.listening" : "voice.hold")}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            talk.start();
          }}
          onPointerUp={talk.stop}
          onPointerCancel={talk.stop}
          onKeyDown={(event) => {
            if ((event.key === " " || event.key === "Enter") && !event.repeat) {
              event.preventDefault();
              talk.start();
            }
          }}
          onKeyUp={(event) => {
            if (event.key === " " || event.key === "Enter") talk.stop();
          }}
          onContextMenu={(event) => event.preventDefault()}
          className={cn(
            "flex size-16 shrink-0 touch-none items-center justify-center rounded-full outline-hidden select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40",
            talk.listening
              ? "scale-105 bg-destructive text-destructive-foreground"
              : "bg-primary text-primary-foreground",
          )}
        >
          <Mic className="size-7 shrink-0" aria-hidden="true" />
        </button>
        <p
          className="min-w-0 text-sm leading-relaxed break-words text-muted-foreground"
          aria-live="polite"
        >
          {!talk.supported
            ? t("voice.unsupported")
            : talk.listening
              ? talk.interim || t("voice.listening")
              : `${t("voice.hold")}. ${t(isManager ? "voice.hintManager" : "voice.hintAgent")}`}
        </p>
      </div>

      <form onSubmit={onSubmit} className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          aria-label={t("voice.typeLabel")}
          placeholder={t("voice.placeholder")}
          maxLength={200}
          className="h-11"
        />
        <Button type="submit" className="h-11" disabled={busy || typed.trim() === ""}>
          <Send aria-hidden="true" />
          {t("voice.send")}
        </Button>
      </form>

      {lines.length > 0 ? (
        <ol role="log" aria-live="polite" className="mt-3 grid gap-2">
          {lines.map((line) => (
            <li
              key={line.id}
              className={cn(
                "max-w-[92%] rounded-xl px-3 py-2 text-sm leading-relaxed break-words",
                line.who === "you"
                  ? "justify-self-end bg-secondary text-secondary-foreground"
                  : "justify-self-start bg-muted text-foreground",
              )}
            >
              <span className="sr-only">{t(line.who === "you" ? "voice.you" : "voice.app")}: </span>
              {line.text}
            </li>
          ))}
        </ol>
      ) : null}

      {choices.length > 0 ? (
        <ol className="mt-3 grid gap-2">
          {choices.map((label, index) => (
            <li key={label + index}>
              <Button
                type="button"
                variant="outline"
                className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"
                onClick={() => handle({ kind: "choose", index })}
              >
                {index + 1}. {label}
              </Button>
            </li>
          ))}
          <li>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => handle({ kind: "cancel" })}
            >
              {t("voice.cancel")}
            </Button>
          </li>
        </ol>
      ) : null}

      {pending?.step === "confirm" ? (
        <div className="mt-3 rounded-xl border border-primary/40 p-3">
          <p className="text-sm font-medium break-words text-foreground">
            {pending.lead.full_name} → {pending.member.display_name}
          </p>
          <p className="text-xs text-muted-foreground" role="timer">
            {t("voice.expiresIn", {
              seconds: Math.max(0, Math.ceil((pending.expiresAt - now) / 1000)),
            })}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button type="button" className="h-11" onClick={() => handle({ kind: "confirm" })}>
              {t("voice.confirm")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => handle({ kind: "cancel" })}
            >
              {t("voice.cancel")}
            </Button>
          </div>
        </div>
      ) : null}
      {busy ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {t("voice.working")}
        </p>
      ) : null}
    </section>
  );
}
