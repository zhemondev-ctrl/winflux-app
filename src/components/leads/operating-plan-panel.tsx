import { Link } from "@tanstack/react-router";
import { formatWhen } from "@/lib/leads";
import type { OperationalPlan } from "@/lib/operating-plan";

export function OperatingPlanPanel({
  plan,
  nameOf,
}: {
  plan: OperationalPlan;
  nameOf: (id: string | null) => string;
}) {
  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-4" aria-label="Operational plan">
      <h2 className="text-lg font-semibold text-foreground">Operational plan</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Observe → Diagnose → Plan → Service → Solution. Rule-based recommendations, not executed actions.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {plan.observed} leads observed · {plan.steps.length} recommended reviews · {formatWhen(new Date(plan.observedAt))}
      </p>
      {plan.partial && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          Partial data: this plan only covers the loaded, authorized lead records.
        </p>
      )}
      {plan.steps.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No review recommendations in this snapshot.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {plan.steps.slice(0, 20).map((step) => (
            <li key={step.leadId} className="py-3">
              <Link to="/leads/$leadId" params={{ leadId: step.leadId }} className="font-medium text-primary underline-offset-4 hover:underline">
                {step.name}
              </Link>
              <p className="mt-1 text-sm font-medium text-foreground">{step.service}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.solution}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {step.ownerId ? nameOf(step.ownerId) : "Manager review"} · Suggested review by {formatWhen(new Date(step.reviewBy))}
                {step.approvalRequired ? " · Manager confirmation required" : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
      {plan.steps.length > 20 && <p className="mt-2 text-xs text-muted-foreground">Showing the first 20 prioritized recommendations.</p>}
    </section>
  );
}
