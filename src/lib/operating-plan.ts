import { isStage, isClosed, type OrgRole } from "./leads";
import { isNextAction, nextActionLabel, nextActionStatus } from "./next-action";

export type LeadNode = {
  id: string;
  full_name: string;
  stage: string;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  next_action: string | null;
  last_activity_at: string | null;
  created_at: string;
};

export type PlanStep = {
  leadId: string;
  name: string;
  ownerId: string | null;
  issue: "escalated" | "unassigned" | "missing_action" | "overdue" | "stalled" | "due_today" | "invalid_stage";
  priority: number;
  service: string;
  solution: string;
  reviewBy: string;
  approvalRequired: boolean;
};

export type OperationalPlan = {
  observedAt: string;
  observed: number;
  partial: boolean;
  steps: PlanStep[];
};

const HOUR = 3_600_000;

// Pure, read-only planning over an authorized snapshot. Never executes an action.
export function buildOperationalPlan(input: {
  leads: readonly LeadNode[];
  total: number;
  userId: string;
  role: OrgRole;
  now: Date;
}): OperationalPlan {
  const { now, role, userId } = input;
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid observation time");
  const visible = input.leads.filter(
    (lead) => role === "manager" || lead.assigned_to === userId,
  );
  const seen = new Set<string>();
  const steps: PlanStep[] = [];
  for (const lead of visible) {
    if (seen.has(lead.id)) continue;
    seen.add(lead.id);
    if (isStage(lead.stage) && isClosed(lead.stage)) continue;
    const status = nextActionStatus(lead.next_follow_up_at, now);
    const last = Date.parse(lead.last_activity_at ?? lead.created_at);
    const action = lead.next_action && isNextAction(lead.next_action)
      ? nextActionLabel(lead.next_action)
      : "Review the next action";
    const add = (
      issue: PlanStep["issue"],
      priority: number,
      service: string,
      solution: string,
      hours: number,
      approvalRequired = false,
    ) => {
      steps.push({
        leadId: lead.id,
        name: lead.full_name,
        ownerId: lead.assigned_to,
        issue,
        priority,
        service,
        solution,
        reviewBy: new Date(now.getTime() + hours * HOUR).toISOString(),
        approvalRequired,
      });
    };
    if (!isStage(lead.stage)) {
      add("invalid_stage", 0, "Data quality review", "Verify the recorded stage before contacting the client.", 1);
    } else if (!lead.assigned_to) {
      add("unassigned", 0, "Allocation review", "Manager: select an active agent and confirm the assignment.", 1, true);
    } else if (status === "escalated") {
      add("escalated", 1, "Escalation support", "Review the missed deadline and agree a recovery step: " + action + ".", 1);
    } else if (status === "none" || !lead.next_action || !isNextAction(lead.next_action)) {
      add("missing_action", 2, "Follow-up planning", "Review contact history, log the next interaction and agree a concrete action and deadline.", 4);
    } else if (status === "overdue") {
      add("overdue", 3, "Deadline recovery", "Review and complete the agreed action: " + action + ".", 2);
    } else if (!Number.isFinite(last) || now.getTime() - last >= 7 * 24 * HOUR) {
      add("stalled", 4, "Opportunity review", "Check the last recorded interaction and whether the existing plan still fits.", 24);
    } else if (status === "today") {
      add("due_today", 5, "Execution assistance", "Complete the scheduled action: " + action + ".", 4);
    }
  }
  steps.sort((a, b) => a.priority - b.priority || a.leadId.localeCompare(b.leadId));
  return {
    observedAt: now.toISOString(),
    observed: seen.size,
    partial: input.total > seen.size,
    steps,
  };
}
