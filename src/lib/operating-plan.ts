// Operational Intelligence, phase 1: a read-only plan worked out from the lead rows the signed-in
// person is already allowed to read. Fixed rules only (no AI model), nothing is saved or sent, and
// every recommendation names the lead it came from. The steps are:
// observe (which rows were read) -> diagnose (one issue per lead) -> prioritize -> plan (a suggested
// review time) -> service (the kind of help) -> solution (what to do in the existing lead page).
import { isClosed, isStage, type OrgRole } from "@/lib/leads";
import { ESCALATE_AFTER_HOURS, isNextAction, nextActionStatus } from "@/lib/next-action";

export const PLAN_STEPS = [
  "observe",
  "diagnose",
  "prioritize",
  "plan",
  "service",
  "solution",
] as const;

// In priority order: the first one is looked at first.
export const PLAN_ISSUES = [
  "invalid_data",
  "unassigned",
  "inactive_owner",
  "escalated",
  "missing_action",
  "overdue",
  "stalled",
  "due_today",
] as const;
export type PlanIssue = (typeof PLAN_ISSUES)[number];

export const DATA_FLAGS = [
  "invalid_stage",
  "missing_name",
  "invalid_deadline",
  "invalid_action",
  "invalid_dates",
] as const;
export type DataFlag = (typeof DATA_FLAGS)[number];

// A lead with no recorded contact for this long is reviewed even when its next action is on time.
export const STALLED_DAYS = 7;
// The panel shows this many recommendations before "show all".
export const PLAN_PREVIEW = 20;
const HOUR = 3_600_000;

// The lead fields the plan reads: one knowledge node per lead.
export type LeadNode = {
  id: string;
  full_name: string;
  stage: string;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  next_action: string | null;
  last_activity_at: string | null;
  created_at: string;
  do_not_contact: boolean;
};

export type PlanStep = {
  leadId: string;
  name: string;
  stage: string;
  ownerId: string | null;
  issue: PlanIssue;
  priority: number;
  // The recorded next action when it is a known one, else null.
  action: string | null;
  dueAt: string | null;
  lastActivityAt: string | null;
  // A suggestion for when to look at the lead; never saved as the lead's deadline.
  reviewBy: string;
  // True when the fix is a (re)assignment, which only a manager can confirm on the lead page.
  approvalRequired: boolean;
  flags: DataFlag[];
};

export type PlanCoverage = {
  loaded: number;
  total: number;
  // True when more leads exist than were read; the plan says nothing about the rest.
  partial: boolean;
  observed: number;
  outOfScope: number;
  closed: number;
  held: number;
  open: number;
  onTrack: number;
};

export type OperationalPlan = { observedAt: string; coverage: PlanCoverage; steps: PlanStep[] };

export type PlanInput = {
  leads: readonly LeadNode[];
  // How many leads the person may read in all, as reported by the same query.
  total: number;
  userId: string;
  role: OrgRole;
  now: Date;
  // Active members' ids, when known. Without it no owner is called inactive.
  activeOwnerIds?: readonly string[];
};

const validTime = (text: string | null) => text !== null && Number.isFinite(Date.parse(text));

function dataFlags(lead: LeadNode): DataFlag[] {
  const flags: DataFlag[] = [];
  if (!isStage(lead.stage)) flags.push("invalid_stage");
  if (lead.full_name.trim() === "") flags.push("missing_name");
  if (lead.next_follow_up_at !== null && !validTime(lead.next_follow_up_at))
    flags.push("invalid_deadline");
  if (lead.next_action !== null && lead.next_action !== "" && !isNextAction(lead.next_action))
    flags.push("invalid_action");
  if (
    !validTime(lead.created_at) ||
    (lead.last_activity_at !== null && !validTime(lead.last_activity_at))
  )
    flags.push("invalid_dates");
  return flags;
}

export function buildOperationalPlan(input: PlanInput): OperationalPlan {
  const { now, role, userId } = input;
  const at = now.getTime();
  if (!Number.isFinite(at)) throw new Error("Invalid observation time");
  const activeOwners = input.activeOwnerIds ? new Set(input.activeOwnerIds) : null;
  const seen = new Set<string>();
  const steps: PlanStep[] = [];
  let outOfScope = 0;
  let closed = 0;
  let held = 0;
  let open = 0;

  for (const lead of input.leads) {
    if (seen.has(lead.id)) continue;
    // The database already limits an agent to their own leads; this keeps the rule here too.
    if (role !== "manager" && lead.assigned_to !== userId) {
      outOfScope += 1;
      continue;
    }
    seen.add(lead.id);
    if (isStage(lead.stage) && isClosed(lead.stage)) {
      closed += 1;
      continue;
    }
    const flags = dataFlags(lead);
    // No contact is ever suggested for a client who asked not to be contacted.
    if (lead.do_not_contact && flags.length === 0) {
      held += 1;
      continue;
    }
    open += 1;
    const status = nextActionStatus(lead.next_follow_up_at, now);
    const due = lead.next_follow_up_at ? Date.parse(lead.next_follow_up_at) : Number.NaN;
    const last = Date.parse(lead.last_activity_at ?? lead.created_at);

    let issue: PlanIssue | null = null;
    let reviewAt = at + HOUR;
    if (flags.length > 0) issue = "invalid_data";
    else if (!lead.assigned_to) issue = "unassigned";
    else if (role === "manager" && activeOwners && !activeOwners.has(lead.assigned_to)) {
      issue = "inactive_owner";
      reviewAt = at + 4 * HOUR;
    } else if (status === "escalated") issue = "escalated";
    else if (status === "none") {
      issue = "missing_action";
      reviewAt = at + 4 * HOUR;
    } else if (status === "overdue") {
      // Look at it before the engine escalates it to the manager.
      issue = "overdue";
      reviewAt = due + ESCALATE_AFTER_HOURS * HOUR;
    } else if (at - last >= STALLED_DAYS * 24 * HOUR) {
      issue = "stalled";
      reviewAt = at + 24 * HOUR;
    } else if (status === "today") {
      issue = "due_today";
      reviewAt = due;
    }
    if (issue === null) continue;
    steps.push({
      leadId: lead.id,
      name: lead.full_name.trim(),
      stage: lead.stage,
      ownerId: lead.assigned_to,
      issue,
      priority: PLAN_ISSUES.indexOf(issue),
      action: lead.next_action && isNextAction(lead.next_action) ? lead.next_action : null,
      dueAt: validTime(lead.next_follow_up_at) ? lead.next_follow_up_at : null,
      lastActivityAt: validTime(lead.last_activity_at) ? lead.last_activity_at : null,
      reviewBy: new Date(reviewAt).toISOString(),
      approvalRequired: issue === "unassigned" || issue === "inactive_owner",
      flags,
    });
  }

  steps.sort(
    (a, b) =>
      a.priority - b.priority ||
      a.reviewBy.localeCompare(b.reviewBy) ||
      a.leadId.localeCompare(b.leadId),
  );
  return {
    observedAt: now.toISOString(),
    coverage: {
      loaded: input.leads.length,
      total: input.total,
      partial: input.total > input.leads.length,
      observed: seen.size,
      outOfScope,
      closed,
      held,
      open,
      onTrack: open - steps.length,
    },
    steps,
  };
}
