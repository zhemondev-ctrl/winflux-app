import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { selectClass } from "@/components/leads/parts";
import { leadActionMessage, useLeadAction } from "@/components/leads/use-lead-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  fromLocalInput,
  isClosed,
  isStage,
  STAGE_LABELS,
  STAGES,
  toLocalInput,
  type OrgRole,
  type Stage,
} from "@/lib/leads";
import { logLeadActivity } from "@/lib/leads.functions";
import {
  activityErrors,
  CHANNEL_LABELS,
  CHANNELS,
  ESCALATE_AFTER_HOURS,
  isNextAction,
  NEXT_ACTION_LABELS,
  NEXT_ACTION_MAX_DAYS,
  NEXT_ACTIONS,
  OUTCOME_LABELS,
  OUTCOMES,
  suggestNext,
  type ActivityField,
  type Channel,
  type NextAction,
  type Outcome,
} from "@/lib/next-action";

function Choice<T extends string>({
  legend,
  options,
  labels,
  value,
  onChange,
}: {
  legend: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium text-foreground">{legend}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {options.map((option) => (
          <Button
            key={option}
            type="button"
            className="h-11 px-2 sm:h-10"
            variant={value === option ? "default" : "outline"}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {labels[option]}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

const YES_NO = ["yes", "no"] as const;
const YES_NO_LABELS = { yes: "Yes, it moved forward", no: "No progress" } as const;

// Next Action Engine: a contact can only be saved together with the lead's next action and deadline.
export function LogActivityForm({
  lead,
  role,
  ownerName,
  onDone,
}: {
  lead: { id: string; stage: string };
  role: OrgRole;
  ownerName: string;
  onDone: () => void;
}) {
  const save = useLeadAction(useServerFn(logLeadActivity), {
    success: "Activity saved.",
    toastErrors: false,
  });
  const current: Stage = isStage(lead.stage) ? lead.stage : "new";
  const [channel, setChannel] = useState<Channel>("call");
  const [outcome, setOutcome] = useState<Outcome>("spoke");
  const [progressed, setProgressed] = useState(false);
  const [summary, setSummary] = useState("");
  const [stage, setStage] = useState<Stage>(current);
  const [touched, setTouched] = useState(false);
  const [next, setNext] = useState(() => {
    const proposal = suggestNext("spoke", false, new Date());
    return {
      action: proposal.action as NextAction | "",
      due: toLocalInput(proposal.dueAt.toISOString()),
    };
  });
  const [errors, setErrors] = useState<Partial<Record<ActivityField, string>>>({});

  // The system proposes the next action and deadline until the person chooses their own.
  function propose(nextOutcome: Outcome, nextProgressed: boolean) {
    if (touched) return;
    const proposal = suggestNext(nextOutcome, nextProgressed, new Date());
    setNext({ action: proposal.action, due: toLocalInput(proposal.dueAt.toISOString()) });
  }

  const closing = isClosed(stage);
  const stages = STAGES.filter(
    (option) => option === current || role === "manager" || !isClosed(current),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = {
      channel,
      outcome,
      progressed: outcome === "spoke" && progressed,
      summary,
      stage,
      nextAction: closing ? ("" as const) : next.action,
      nextDueAt: closing ? null : fromLocalInput(next.due),
    };
    const found = activityErrors(input, new Date());
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    save.mutate({ ...input, leadId: lead.id }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Choice
        legend="How did you contact the client?"
        options={CHANNELS}
        labels={CHANNEL_LABELS}
        value={channel}
        onChange={setChannel}
      />
      <Choice
        legend="What happened?"
        options={OUTCOMES}
        labels={OUTCOME_LABELS}
        value={outcome}
        onChange={(value) => {
          setOutcome(value);
          propose(value, value === "spoke" && progressed);
        }}
      />
      {outcome === "spoke" ? (
        <>
          <Choice
            legend="Did the sale move forward?"
            options={YES_NO}
            labels={YES_NO_LABELS}
            value={progressed ? "yes" : "no"}
            onChange={(value) => {
              setProgressed(value === "yes");
              propose(outcome, value === "yes");
            }}
          />
          <div className="grid gap-2">
            <Label htmlFor="activity-stage">Stage after this contact</Label>
            <select
              id="activity-stage"
              className={selectClass}
              value={stage}
              onChange={(event) => isStage(event.target.value) && setStage(event.target.value)}
            >
              {stages.map((option) => (
                <option key={option} value={option}>
                  {STAGE_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor="activity-summary">
          {outcome === "spoke" ? "What was discussed?" : "Note (optional)"}
        </Label>
        <Textarea
          id="activity-summary"
          rows={3}
          maxLength={2000}
          value={summary}
          aria-invalid={errors.summary ? true : undefined}
          onChange={(event) => setSummary(event.target.value)}
        />
        {errors.summary ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.summary}
          </p>
        ) : null}
      </div>

      {closing ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          A won or lost lead needs no next action.
        </p>
      ) : (
        <fieldset className="grid gap-3 rounded-xl border border-border p-3">
          <legend className="px-1 text-sm font-semibold text-foreground">Next action</legend>
          <div className="grid gap-2">
            <Label htmlFor="activity-next">What must happen next?</Label>
            <select
              id="activity-next"
              className={`${selectClass} h-11 sm:h-10`}
              value={next.action}
              aria-invalid={errors.nextAction ? true : undefined}
              onChange={(event) => {
                const value = event.target.value;
                setTouched(true);
                setNext((now) => ({ ...now, action: isNextAction(value) ? value : "" }));
              }}
            >
              <option value="">Choose…</option>
              {NEXT_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {NEXT_ACTION_LABELS[action]}
                </option>
              ))}
            </select>
            {errors.nextAction ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.nextAction}
              </p>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="activity-due">Deadline</Label>
            <Input
              id="activity-due"
              type="datetime-local"
              className="h-11 sm:h-10"
              value={next.due}
              aria-invalid={errors.nextDueAt ? true : undefined}
              onChange={(event) => {
                setTouched(true);
                setNext((now) => ({ ...now, due: event.target.value }));
              }}
            />
            {errors.nextDueAt ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.nextDueAt}
              </p>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Responsible: {ownerName}. Within {NEXT_ACTION_MAX_DAYS} days. If it is more than{" "}
            {ESCALATE_AFTER_HOURS} hours late, it is escalated to the manager.
          </p>
        </fieldset>
      )}

      {save.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {leadActionMessage(save.error)}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={save.isPending}
        className="h-12 w-full text-base sm:h-10 sm:text-sm"
      >
        {save.isPending ? "Saving…" : "Save activity"}
      </Button>
    </form>
  );
}
