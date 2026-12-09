import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent, type ReactNode } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { useLang } from "@/components/lang";
import { selectClass } from "@/components/leads/parts";
import { LeadActionError } from "@/components/leads/use-lead-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  closesLead,
  isReason,
  isTerminal,
  REASONS,
  reportErrors,
  resultsFor,
  suggestAfter,
  type Reason,
  type ReportInput,
  type ReportField,
  type ReportProblem,
  type Result,
} from "@/lib/call-report";
import { actionLabel, stageLabel, type MessageKey } from "@/lib/i18n";
import {
  fromLocalInput,
  isClosed,
  isStage,
  STAGES,
  toLocalInput,
  type OrgRole,
  type Stage,
} from "@/lib/leads";
import { reportLeadContact } from "@/lib/leads.functions";
import {
  CHANNELS,
  ESCALATE_AFTER_HOURS,
  isNextAction,
  NEXT_ACTION_MAX_DAYS,
  NEXT_ACTIONS,
  type Channel,
  type NextAction,
} from "@/lib/next-action";
import { cn } from "@/lib/utils";

type ReportLead = { id: string; stage: string };

function Choice<T extends string>({
  legend,
  options,
  label,
  value,
  onChange,
  error,
}: {
  legend: string;
  options: readonly T[];
  label: (option: T) => string;
  value: T | "";
  onChange: (value: T) => void;
  error?: string | undefined;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium text-foreground">{legend}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {options.map((option) => (
          <Button
            key={option}
            type="button"
            className="h-auto min-h-11 px-2 py-2 leading-snug whitespace-normal"
            variant={value === option ? "default" : "outline"}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {label(option)}
          </Button>
        ))}
      </div>
      <Problem>{error}</Problem>
    </fieldset>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-sm leading-relaxed text-destructive">
      {children}
    </p>
  ) : null;
}

const YES_NO = ["yes", "no"] as const;

// The questions change with the result; an open lead is never saved without a next action and
// deadline, and one opened form saves at most one report however often it is submitted.
export function CallReportForm({
  lead,
  ownerName,
  onDone,
}: {
  lead: ReportLead;
  ownerName: string;
  onDone: () => void;
}) {
  const { lang, t } = useLang();
  const queryClient = useQueryClient();
  const send = useServerFn(reportLeadContact);
  const current: Stage = isStage(lead.stage) ? lead.stage : "new";
  const reopening = isClosed(current);
  const [reportId] = useState(() => crypto.randomUUID());
  const [channel, setChannel] = useState<Channel>("call");
  const [result, setResult] = useState<Result | "">("");
  const [progressed, setProgressed] = useState(false);
  const [summary, setSummary] = useState("");
  const [reason, setReason] = useState<Reason | "">("");
  const [verified, setVerified] = useState(false);
  const [stage, setStage] = useState<Stage>(reopening ? "contacted" : current);
  const [touched, setTouched] = useState(false);
  const [next, setNext] = useState<{ action: NextAction | ""; due: string }>({
    action: "",
    due: "",
  });
  const [errors, setErrors] = useState<Partial<Record<ReportField, ReportProblem>>>({});

  const save = useMutation({
    mutationFn: async (data: ReportInput & { leadId: string; reportId: string }) => {
      const outcome = await send({ data });
      if (!outcome.ok) throw new LeadActionError(outcome.code);
      return outcome;
    },
    onSuccess: async (outcome) => {
      toast.success(t(outcome.already ? "report.alreadySaved" : "report.saved"));
      onDone();
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
  });

  // The system proposes the next action and deadline until the person chooses their own.
  function propose(nextResult: Result, nextProgressed: boolean) {
    if (touched && nextResult !== "callback") return;
    const proposal = suggestAfter(nextResult, nextProgressed, new Date());
    setNext({
      action: proposal.action,
      due: proposal.dueAt ? toLocalInput(proposal.dueAt.toISOString()) : "",
    });
  }

  // A closed lead can only be reported on by a manager who reopens it, so it gets no closing results.
  const results = resultsFor(channel).filter((option) => !reopening || !isTerminal(option));
  const closing = result !== "" && closesLead({ result, stage });
  const stages = STAGES.filter((option) => option !== "lost" && (!reopening || !isClosed(option)));
  const problem = (field: ReportField) => {
    const found = errors[field];
    return found ? t(`problem.${found}`, { days: NEXT_ACTION_MAX_DAYS }) : undefined;
  };
  const noteLabel: MessageKey =
    result === "connected"
      ? "report.note"
      : result === "do_not_contact"
        ? "report.noteSaid"
        : "report.noteOptional";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending || result === "") return;
    const input = {
      channel,
      result,
      progressed: result === "connected" && progressed,
      summary,
      reason: result === "not_interested" ? reason : ("" as const),
      verified: result === "wrong_number" && verified,
      stage: result === "connected" || reopening ? stage : current,
      nextAction: closing ? ("" as const) : result === "callback" ? "call_back" : next.action,
      nextDueAt: closing ? null : fromLocalInput(next.due),
    };
    const found = reportErrors(input, new Date());
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    save.mutate({ ...input, leadId: lead.id, reportId });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Choice
        legend={t("report.channel")}
        options={CHANNELS}
        label={(option) => t(`channel.${option}`)}
        value={channel}
        onChange={(value) => {
          setChannel(value);
          if (result !== "" && !resultsFor(value).includes(result)) setResult("");
        }}
      />
      <Choice
        legend={t("report.result")}
        options={results}
        label={(option) => t(`result.${option}`)}
        value={result}
        error={problem("result")}
        onChange={(value) => {
          setResult(value);
          setErrors({});
          propose(value, value === "connected" && progressed);
        }}
      />

      {result === "connected" ? (
        <Choice
          legend={t("report.progress")}
          options={YES_NO}
          label={(option) => t(option === "yes" ? "report.progressYes" : "report.progressNo")}
          value={progressed ? "yes" : "no"}
          onChange={(value) => {
            setProgressed(value === "yes");
            propose("connected", value === "yes");
          }}
        />
      ) : null}
      {result === "connected" || (reopening && result !== "") ? (
        <div className="grid gap-2">
          <Label htmlFor="report-stage">{t("report.stage")}</Label>
          <select
            id="report-stage"
            className={`${selectClass} h-11`}
            value={stage}
            onChange={(event) => isStage(event.target.value) && setStage(event.target.value)}
          >
            {stages.map((option) => (
              <option key={option} value={option}>
                {stageLabel(lang, option)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {result === "not_interested" ? (
        <Choice
          legend={t("report.reason")}
          options={REASONS}
          label={(option) => t(`reason.${option}`)}
          value={reason}
          error={problem("reason")}
          onChange={(value) => isReason(value) && setReason(value)}
        />
      ) : null}

      {result === "wrong_number" ? (
        <div className="grid gap-2 rounded-xl border border-border p-3">
          <label className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-primary"
              checked={verified}
              aria-invalid={errors.verified ? true : undefined}
              onChange={(event) => setVerified(event.target.checked)}
            />
            <span className="leading-relaxed">{t("report.verify")}</span>
          </label>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("report.verifyHint")}</p>
          <Problem>{problem("verified")}</Problem>
        </div>
      ) : null}

      {result !== "" ? (
        <div className="grid gap-2">
          <Label htmlFor="report-note">{t(noteLabel)}</Label>
          <Textarea
            id="report-note"
            rows={3}
            maxLength={2000}
            value={summary}
            aria-invalid={errors.summary ? true : undefined}
            onChange={(event) => setSummary(event.target.value)}
          />
          <Problem>{problem("summary")}</Problem>
        </div>
      ) : null}

      {result === "" ? null : closing ? (
        <p
          role="note"
          className={cn(
            "rounded-lg px-3 py-2 text-sm leading-relaxed",
            result === "do_not_contact"
              ? "border border-destructive/40 font-medium text-destructive"
              : "bg-muted text-muted-foreground",
          )}
        >
          {t(
            result === "do_not_contact"
              ? "report.closesDnc"
              : isTerminal(result)
                ? "report.closesLost"
                : "report.closesStage",
          )}
        </p>
      ) : (
        <fieldset className="grid gap-3 rounded-xl border border-border p-3">
          <legend className="px-1 text-sm font-semibold text-foreground">{t("report.next")}</legend>
          {result === "callback" ? null : (
            <div className="grid gap-2">
              <Label htmlFor="report-next">{t("report.nextWhat")}</Label>
              <select
                id="report-next"
                className={`${selectClass} h-11`}
                value={next.action}
                aria-invalid={errors.nextAction ? true : undefined}
                onChange={(event) => {
                  const value = event.target.value;
                  setTouched(true);
                  setNext((now) => ({ ...now, action: isNextAction(value) ? value : "" }));
                }}
              >
                <option value="">{t("report.choose")}</option>
                {NEXT_ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {actionLabel(lang, action)}
                  </option>
                ))}
              </select>
              <Problem>{problem("nextAction")}</Problem>
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="report-due">
              {t(result === "callback" ? "report.callbackWhen" : "report.deadline")}
            </Label>
            <Input
              id="report-due"
              type="datetime-local"
              className="h-11"
              value={next.due}
              aria-invalid={errors.nextDueAt ? true : undefined}
              onChange={(event) => {
                setTouched(true);
                setNext((now) => ({ ...now, due: event.target.value }));
              }}
            />
            <Problem>{problem("nextDueAt")}</Problem>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("report.nextHint", {
              owner: ownerName,
              days: NEXT_ACTION_MAX_DAYS,
              hours: ESCALATE_AFTER_HOURS,
            })}
          </p>
        </fieldset>
      )}

      <Problem>
        {save.isError
          ? t(`error.${save.error instanceof LeadActionError ? save.error.code : "failed"}`)
          : null}
      </Problem>
      <Button
        type="submit"
        disabled={save.isPending || result === ""}
        className="h-12 w-full text-base"
      >
        {save.isPending ? t("report.saving") : t("report.save")}
      </Button>
    </form>
  );
}

// Opens the report for one lead. `compact` shows only the icon, for lists.
export function ReportButton({
  lead,
  leadName,
  role,
  ownerName,
  compact = false,
  className,
}: {
  lead: ReportLead;
  leadName: string;
  role: OrgRole;
  ownerName: string;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  // Only a manager can report on a won or lost lead, which reopens it.
  if (isStage(lead.stage) && isClosed(lead.stage) && role !== "manager") return null;
  return (
    <>
      {compact ? (
        <button
          type="button"
          aria-label={t("report.buttonFor", { name: leadName })}
          className={className}
          onClick={() => setOpen(true)}
        >
          <ClipboardCheck className="size-5 shrink-0" aria-hidden="true" />
        </button>
      ) : (
        <Button type="button" className={className} onClick={() => setOpen(true)}>
          <ClipboardCheck aria-hidden="true" />
          {t("report.button")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("report.title")}</DialogTitle>
            <DialogDescription>
              {leadName} · {t("report.intro")}
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <CallReportForm lead={lead} ownerName={ownerName} onDone={() => setOpen(false)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
