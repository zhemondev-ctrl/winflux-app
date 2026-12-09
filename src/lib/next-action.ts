// Next Action Engine rules shared by pages and server functions. The database enforces the same
// rules in `lead_log_activity`; these copies exist for instant feedback.
import { followUpStatus, isClosed, type Stage } from "@/lib/leads";

export const CHANNELS = ["call", "message", "meeting", "site_visit"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABELS: Record<Channel, string> = {
  call: "Call",
  message: "Message",
  meeting: "Meeting",
  site_visit: "Site visit",
};

export const OUTCOMES = ["spoke", "no_answer"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const OUTCOME_LABELS: Record<Outcome, string> = {
  spoke: "Spoke with client",
  no_answer: "No answer",
};

export const NEXT_ACTIONS = [
  "call_back",
  "send_details",
  "site_visit",
  "meeting",
  "send_offer",
  "collect_booking",
  "other",
] as const;
export type NextAction = (typeof NEXT_ACTIONS)[number];
export const NEXT_ACTION_LABELS: Record<NextAction, string> = {
  call_back: "Call back",
  send_details: "Send project details",
  site_visit: "Arrange site visit",
  meeting: "Hold meeting",
  send_offer: "Send price offer",
  collect_booking: "Collect booking money",
  other: "Other follow-up",
};

export function isChannel(value: string): value is Channel {
  return (CHANNELS as readonly string[]).includes(value);
}
export function isOutcome(value: string): value is Outcome {
  return (OUTCOMES as readonly string[]).includes(value);
}
export function isNextAction(value: string): value is NextAction {
  return (NEXT_ACTIONS as readonly string[]).includes(value);
}
export function nextActionLabel(value: string): string {
  return isNextAction(value) ? NEXT_ACTION_LABELS[value] : "Follow up";
}

// A next action may be at most this far ahead, and is escalated to the manager this long after its deadline.
export const NEXT_ACTION_MAX_DAYS = 14;
export const ESCALATE_AFTER_HOURS = 24;
export const SUMMARY_MAX = 2000;
const HOUR = 3_600_000;

export type ActivityInput = {
  channel: Channel;
  outcome: Outcome;
  progressed: boolean;
  summary: string;
  stage: Stage;
  nextAction: NextAction | "";
  nextDueAt: string | null;
};
export type ActivityField = "summary" | "nextAction" | "nextDueAt";

// Field-by-field problems; an empty object means the activity can be saved.
export function activityErrors(
  input: ActivityInput,
  now: Date,
): Partial<Record<ActivityField, string>> {
  const errors: Partial<Record<ActivityField, string>> = {};
  const summary = input.summary.trim();
  if (input.outcome === "spoke" && summary === "")
    errors.summary = "Write what was discussed with the client.";
  else if (summary.length > SUMMARY_MAX)
    errors.summary = "The summary is too long (2000 characters at most).";
  if (isClosed(input.stage)) return errors;
  if (input.nextAction === "") errors.nextAction = "Choose the next action.";
  const due = input.nextDueAt ? new Date(input.nextDueAt).getTime() : Number.NaN;
  if (Number.isNaN(due)) errors.nextDueAt = "Choose when the next action must be done.";
  else if (due <= now.getTime()) errors.nextDueAt = "The deadline must be in the future.";
  else if (due > now.getTime() + NEXT_ACTION_MAX_DAYS * 24 * HOUR)
    errors.nextDueAt = `The deadline must be within ${NEXT_ACTION_MAX_DAYS} days.`;
  return errors;
}

// The next action and deadline the system proposes after a contact.
export function suggestNext(
  outcome: Outcome,
  progressed: boolean,
  now: Date,
): { action: NextAction; dueAt: Date } {
  if (outcome === "no_answer")
    return { action: "call_back", dueAt: new Date(now.getTime() + 4 * HOUR) };
  if (progressed) return { action: "send_details", dueAt: new Date(now.getTime() + 24 * HOUR) };
  return { action: "call_back", dueAt: new Date(now.getTime() + 72 * HOUR) };
}

export type ActionStatus = "none" | "escalated" | "overdue" | "today" | "upcoming";

// Where an open lead's next action stands. "escalated" means it is late enough to reach the manager.
export function nextActionStatus(at: string | null, now: Date): ActionStatus {
  const status = followUpStatus(at, now);
  if (status === "overdue" && at) {
    const late = now.getTime() - new Date(at).getTime();
    return late > ESCALATE_AFTER_HOURS * HOUR ? "escalated" : "overdue";
  }
  return status;
}

type ActivityFacts = { outcome: string; progressed: boolean };

// Execution over activity: how many contacts reached the client and moved the sale forward.
export function executionStats(activities: ActivityFacts[]) {
  const contacts = activities.length;
  const reached = activities.filter((activity) => activity.outcome === "spoke").length;
  const progressed = activities.filter((activity) => activity.progressed).length;
  return {
    contacts,
    reached,
    progressed,
    progressRate: contacts === 0 ? 0 : Math.round((progressed / contacts) * 100),
  };
}
