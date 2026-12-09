// Quick after-call report rules shared by the form and the server function. The database function
// `lead_report_contact` enforces the same rules; change both together.
import { isClosed, type Stage } from "@/lib/leads";
import {
  NEXT_ACTION_MAX_DAYS,
  SUMMARY_MAX,
  type Channel,
  type NextAction,
} from "@/lib/next-action";

export const RESULTS = [
  "connected",
  "no_answer",
  "phone_off",
  "callback",
  "not_interested",
  "wrong_number",
  "do_not_contact",
] as const;
export type Result = (typeof RESULTS)[number];
export function isResult(value: string): value is Result {
  return (RESULTS as readonly string[]).includes(value);
}

export const REASONS = [
  "price",
  "location",
  "size",
  "timing",
  "bought_elsewhere",
  "other",
  "unknown",
] as const;
export type Reason = (typeof REASONS)[number];
export function isReason(value: string): value is Reason {
  return (REASONS as readonly string[]).includes(value);
}

// These results end the lead: it is closed as lost and needs no next action.
export function isTerminal(result: Result): boolean {
  return result === "wrong_number" || result === "not_interested" || result === "do_not_contact";
}
// Whether the client themselves was reached.
export function reachedClient(result: Result): boolean {
  return result !== "no_answer" && result !== "phone_off" && result !== "wrong_number";
}
// "Phone off" and "Wrong number" only describe a phone call.
export function resultsFor(channel: Channel): Result[] {
  return RESULTS.filter(
    (result) => channel === "call" || (result !== "phone_off" && result !== "wrong_number"),
  );
}

export type ReportInput = {
  channel: Channel;
  result: Result;
  progressed: boolean;
  summary: string;
  reason: Reason | "";
  verified: boolean;
  stage: Stage;
  nextAction: NextAction | "";
  nextDueAt: string | null;
};
export type ReportField = "result" | "summary" | "reason" | "verified" | "nextAction" | "nextDueAt";
export type ReportProblem =
  | "callOnly"
  | "noteRequired"
  | "noteTooLong"
  | "reasonRequired"
  | "verifyWrongNumber"
  | "nextActionRequired"
  | "deadlineRequired"
  | "callbackTimeRequired"
  | "deadlinePast"
  | "deadlineTooFar";

export function closesLead(input: Pick<ReportInput, "result" | "stage">): boolean {
  return isTerminal(input.result) || isClosed(input.stage);
}

const DAY = 86_400_000;

// Field-by-field problems; an empty object means the report can be saved.
export function reportErrors(
  input: ReportInput,
  now: Date,
): Partial<Record<ReportField, ReportProblem>> {
  const errors: Partial<Record<ReportField, ReportProblem>> = {};
  const summary = input.summary.trim();
  if (!resultsFor(input.channel).includes(input.result)) errors.result = "callOnly";
  if (input.result === "wrong_number" && !input.verified) errors.verified = "verifyWrongNumber";
  if (input.result === "not_interested" && input.reason === "") errors.reason = "reasonRequired";
  const needsNote =
    input.result === "connected" ||
    input.result === "do_not_contact" ||
    (input.result === "not_interested" && input.reason === "other");
  if (needsNote && summary === "") errors.summary = "noteRequired";
  else if (summary.length > SUMMARY_MAX) errors.summary = "noteTooLong";
  if (closesLead(input)) return errors;

  const callback = input.result === "callback";
  if (!callback && input.nextAction === "") errors.nextAction = "nextActionRequired";
  const due = input.nextDueAt ? new Date(input.nextDueAt).getTime() : Number.NaN;
  if (Number.isNaN(due)) errors.nextDueAt = callback ? "callbackTimeRequired" : "deadlineRequired";
  else if (due <= now.getTime()) errors.nextDueAt = "deadlinePast";
  else if (due > now.getTime() + NEXT_ACTION_MAX_DAYS * DAY) errors.nextDueAt = "deadlineTooFar";
  return errors;
}

// The next action and deadline proposed after a result. A callback has no proposed time: the
// agent must enter the time the client asked for.
export function suggestAfter(
  result: Result,
  progressed: boolean,
  now: Date,
): { action: NextAction | ""; dueAt: Date | null } {
  const inHours = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
  if (isTerminal(result)) return { action: "", dueAt: null };
  if (result === "callback") return { action: "call_back", dueAt: null };
  if (result === "no_answer") return { action: "call_back", dueAt: inHours(4) };
  if (result === "phone_off") return { action: "call_back", dueAt: inHours(24) };
  return progressed
    ? { action: "send_details", dueAt: inHours(24) }
    : { action: "call_back", dueAt: inHours(72) };
}
