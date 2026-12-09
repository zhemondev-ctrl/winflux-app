import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, ChevronRight, ShieldAlert, TriangleAlert } from "lucide-react";
import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { actionLabel, formatWhenIn, stageLabel, type MessageKey } from "@/lib/i18n";
import {
  PLAN_PREVIEW,
  PLAN_STEPS,
  STALLED_DAYS,
  type OperationalPlan,
  type PlanIssue,
  type PlanStep,
} from "@/lib/operating-plan";
import { cn } from "@/lib/utils";

export type PlanState =
  | { status: "loading" }
  | { status: "error"; onRetry: () => void }
  | { status: "ready"; plan: OperationalPlan };

const OPEN_LABEL: Record<PlanIssue, MessageKey> = {
  invalid_data: "ops.open.fix",
  unassigned: "ops.open.assign",
  inactive_owner: "ops.open.assign",
  escalated: "ops.open.report",
  missing_action: "ops.open.report",
  overdue: "ops.open.report",
  stalled: "ops.open.report",
  due_today: "ops.open.report",
};
const URGENT: readonly PlanIssue[] = ["invalid_data", "unassigned", "inactive_owner", "escalated"];

// The rule-based plan on Intelligence. It only reads; every action is a link to the lead page,
// where the existing report and assignment rules apply.
export function OperatingPlanPanel({
  state,
  manager,
  userId,
  nameOf,
}: {
  state: PlanState;
  manager: boolean;
  userId: string;
  // A member's name, or null when the id is not on the list this person can read.
  nameOf: (id: string) => string | null;
}) {
  const { lang, t } = useLang();
  const [all, setAll] = useState(false);

  return (
    <section
      aria-labelledby="ops-heading"
      className="mt-5 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5"
    >
      <h2 id="ops-heading" className="text-lg font-semibold tracking-tight text-foreground">
        {t("ops.title")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("ops.intro")}</p>
      <ol
        aria-label={t("ops.steps")}
        className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1.5"
      >
        {PLAN_STEPS.map((step, index) => (
          <li key={step} className="flex items-center gap-1 text-xs text-muted-foreground">
            {index > 0 ? <ChevronRight className="size-3 shrink-0" aria-hidden="true" /> : null}
            <span className="rounded-full bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">
              {t(`ops.step.${step}`)}
            </span>
          </li>
        ))}
      </ol>

      {state.status === "loading" ? (
        <div role="status" aria-live="polite" className="mt-4 grid gap-3">
          <span className="sr-only">{t("ops.loading")}</span>
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl opacity-60" />
        </div>
      ) : state.status === "error" ? (
        <div role="alert" className="mt-4 rounded-xl border border-destructive/40 p-4">
          <p className="font-medium text-foreground">{t("ops.error")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("ops.errorHint")}</p>
          <Button variant="outline" className="mt-3 min-h-11" onClick={state.onRetry}>
            {t("ops.retry")}
          </Button>
        </div>
      ) : (
        <Ready
          plan={state.plan}
          manager={manager}
          all={all}
          onShowAll={() => setAll(true)}
          ownerText={(step) => {
            if (!step.ownerId) return t("ops.ownerNone");
            const name =
              step.ownerId === userId
                ? `${nameOf(step.ownerId) ?? ""} (${t("ops.ownerYou")})`.trim()
                : (nameOf(step.ownerId) ?? t("ops.ownerUnknown"));
            return t("ops.owner", { name });
          }}
        />
      )}
    </section>
  );
}

function Ready({
  plan,
  manager: isManager,
  all: showAll,
  onShowAll,
  ownerText,
}: {
  plan: OperationalPlan;
  manager: boolean;
  all: boolean;
  onShowAll: () => void;
  ownerText: (step: PlanStep) => string;
}) {
  const { lang, t } = useLang();
  const { coverage, steps } = plan;
  const shown = showAll ? steps : steps.slice(0, PLAN_PREVIEW);
  const when = (iso: string) => formatWhenIn(lang, new Date(iso));
  return (
    <>
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Count label={t("ops.count.open")} value={coverage.open} />
        <Count label={t("ops.count.review")} value={steps.length} strong={steps.length > 0} />
        <Count label={t("ops.count.onTrack")} value={coverage.onTrack} />
        <Count label={t("ops.count.closed")} value={coverage.closed} />
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        {t(isManager ? "ops.scopeManager" : "ops.scopeAgent")}{" "}
        {t("ops.readAt", { when: when(plan.observedAt) })}
        {coverage.held > 0 ? ` ${t("ops.held", { count: coverage.held })}` : ""}
      </p>
      {coverage.partial ? (
        <p
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-secondary p-3 text-sm text-secondary-foreground"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t("ops.partial", { loaded: coverage.loaded, total: coverage.total })}</span>
        </p>
      ) : null}

      {steps.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border p-5 text-center">
          <p className="font-medium text-foreground">
            {t(coverage.open === 0 ? "ops.emptyNone" : "ops.emptyClear")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(coverage.open === 0 ? "ops.emptyNoneHint" : "ops.emptyClearHint")}
          </p>
        </div>
      ) : (
        <>
          <ul className="mt-4 grid gap-3">
            {shown.map((step) => (
              <li
                key={step.leadId}
                data-testid="plan-step"
                className="rounded-xl border border-border bg-background p-4"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      URGENT.includes(step.issue)
                        ? "bg-destructive/10 text-destructive"
                        : "bg-accent text-accent-foreground",
                    )}
                  >
                    {t(`ops.issue.${step.issue}`, { days: STALLED_DAYS })}
                  </span>
                  {step.flags.map((flag) => (
                    <span
                      key={flag}
                      className="rounded-full border border-destructive/40 px-2 py-0.5 text-xs text-destructive"
                    >
                      {t(`ops.flag.${flag}`)}
                    </span>
                  ))}
                  {step.approvalRequired ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs font-medium text-foreground">
                      <ShieldAlert className="size-3" aria-hidden="true" />
                      {t("ops.approval")}
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2 min-w-0 break-words text-base font-semibold text-foreground">
                  {step.name === "" ? t("ops.unnamed") : step.name}
                </h3>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {t(`ops.service.${step.issue}`)}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {t(`ops.solution.${step.issue}`, {
                    action: actionLabel(lang, step.action ?? ""),
                  })}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t("ops.observed")} {stageLabel(lang, step.stage)} ·{" "}
                  {step.dueAt
                    ? t("ops.fact.deadline", { when: when(step.dueAt) })
                    : t("ops.fact.noDeadline")}{" "}
                  ·{" "}
                  {step.lastActivityAt
                    ? t("ops.fact.lastContact", { when: when(step.lastActivityAt) })
                    : t("ops.fact.noContact")}
                </p>
                <p className="mt-1 text-xs text-foreground">
                  {ownerText(step)} · {t("ops.reviewBy", { when: when(step.reviewBy) })}
                </p>
                <Link
                  to="/leads/$leadId"
                  params={{ leadId: step.leadId }}
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-primary outline-hidden transition-colors hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {t(OPEN_LABEL[step.issue])}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {steps.length > shown.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-xs text-muted-foreground">
                {t("ops.showing", { shown: shown.length, count: steps.length })}
              </p>
              <Button variant="outline" className="min-h-11" onClick={onShowAll}>
                {t("ops.showAll", { count: steps.length })}
              </Button>
            </div>
          ) : null}
          <p className="mt-3 text-xs text-muted-foreground">{t("ops.reviewNote")}</p>
        </>
      )}
    </>
  );
}

function Count({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  const { lang } = useLang();
  return (
    <div className="flex flex-col-reverse rounded-xl border border-border bg-background p-3">
      <dt className="mt-0.5 text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-2xl font-semibold tabular-nums",
          strong ? "text-destructive" : "text-foreground",
        )}
      >
        {value.toLocaleString(lang === "bn" ? "bn-BD" : "en-GB")}
      </dd>
    </div>
  );
}
