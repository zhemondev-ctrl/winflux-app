// LeadHub rules shared by pages and server functions. The database enforces the same rules;
// these copies exist for instant feedback and are checked against the database in tests.

export const STAGES = ["new", "contacted", "qualified", "proposal", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export type OrgRole = "manager" | "agent";

export const STAGE_LABELS: Record<Stage, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal: "Proposal",
  won: "Won",
  lost: "Lost",
};

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value);
}

export function isClosed(stage: Stage): boolean {
  return stage === "won" || stage === "lost";
}

// One stored form per number. Bangladesh local mobiles (01XXXXXXXXX) become +8801XXXXXXXXX;
// other countries need a leading + or 00. Null when the text is not a usable number.
export function normalizePhone(text: string): string | null {
  const s = text.trim();
  if (!/^\+?[0-9 ().-]+$/.test(s)) return null;
  let d = s.replace(/[^0-9]/g, "");
  if (s.startsWith("+")) {
    // already international
  } else if (d.startsWith("00")) {
    d = d.slice(2);
  } else if (/^01[3-9][0-9]{8}$/.test(d)) {
    d = `880${d.slice(1)}`;
  } else if (!/^8801[3-9][0-9]{8}$/.test(d)) {
    return null;
  }
  if (d.startsWith("8800")) d = `880${d.slice(4)}`;
  if (d.startsWith("8801") && !/^8801[3-9][0-9]{8}$/.test(d)) return null;
  if (!/^[1-9][0-9]{7,14}$/.test(d)) return null;
  return `+${d}`;
}

export const LEAD_LIMITS = { name: 120, phone: 40, email: 254, source: 80, notes: 2000 } as const;

export type LeadInput = {
  fullName: string;
  phone: string;
  email: string;
  source: string;
  notes: string;
};
export type LeadField = keyof LeadInput;

// Field-by-field problems; an empty object means the lead can be saved.
export function leadErrors(input: LeadInput): Partial<Record<LeadField, string>> {
  const errors: Partial<Record<LeadField, string>> = {};
  const name = input.fullName.trim();
  if (name === "") errors.fullName = "Enter the lead's name.";
  else if (name.length > LEAD_LIMITS.name)
    errors.fullName = "The name is too long (120 characters at most).";
  if (input.phone.trim() === "") errors.phone = "Enter the phone number.";
  else if (input.phone.trim().length > LEAD_LIMITS.phone || normalizePhone(input.phone) === null) {
    errors.phone =
      "Enter a Bangladesh mobile like 01712345678, or an international number starting with + and the country code.";
  }
  const email = input.email.trim();
  if (
    email !== "" &&
    (email.length > LEAD_LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    errors.email = "Enter a full email address, or leave it empty.";
  }
  if (input.source.trim().length > LEAD_LIMITS.source)
    errors.source = "The source is too long (80 characters at most).";
  if (input.notes.trim().length > LEAD_LIMITS.notes)
    errors.notes = "The notes are too long (2000 characters at most).";
  return errors;
}

// Why this person can't move a lead to that stage, or null when they can.
export function stageChangeProblem(role: OrgRole, from: Stage, to: Stage): string | null {
  if (from === to) return null;
  if (isClosed(from) && role !== "manager") return "Only a manager can reopen a won or lost lead.";
  return null;
}

export type FollowUpStatus = "none" | "overdue" | "today" | "upcoming";

// "today" is the rest of the viewer's own calendar day.
export function followUpStatus(at: string | null, now: Date): FollowUpStatus {
  if (!at) return "none";
  const due = new Date(at);
  if (Number.isNaN(due.getTime())) return "none";
  if (due.getTime() < now.getTime()) return "overdue";
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return due.getTime() < endOfDay.getTime() ? "today" : "upcoming";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

// Filter text for the lead search, safe to hand to the data API; null when there is nothing to search.
export function leadSearchFilter(query: string): string | null {
  const clean = query
    .replace(/[,()"\\%*_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (clean === "") return null;
  const parts = [`full_name.ilike."*${clean}*"`, `email.ilike."*${clean}*"`];
  const digits = clean.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length >= 3) parts.push(`phone_e164.ilike."*${digits}*"`);
  return parts.join(",");
}

export const LEAD_ERROR_CODES = [
  "not_a_member",
  "invalid_phone",
  "invalid_lead",
  "duplicate_lead",
  "lead_not_found",
  "manager_only",
  "invalid_assignee",
  "reopen_manager_only",
  "lead_closed",
  "summary_required",
  "next_action_required",
  "do_not_contact",
  "wrong_number_unverified",
  "reason_required",
  "duplicate_report",
  "invalid_activity",
] as const;
export type LeadErrorCode = (typeof LEAD_ERROR_CODES)[number] | "failed";

export const LEAD_ERROR_MESSAGES: Record<LeadErrorCode, string> = {
  not_a_member: "You don't have access to a workspace.",
  invalid_phone: "That phone number isn't valid.",
  invalid_lead: "Some of the lead's details aren't valid.",
  duplicate_lead: "A lead with this phone number already exists in your workspace.",
  lead_not_found: "This lead doesn't exist or isn't assigned to you.",
  manager_only: "Only a manager can assign leads.",
  invalid_assignee: "That person isn't an active member of your workspace.",
  reopen_manager_only: "Only a manager can reopen a won or lost lead.",
  lead_closed: "A won or lost lead can't have a follow-up.",
  summary_required: "Write what was discussed with the client.",
  next_action_required: "Set the next action and a deadline within 14 days.",
  do_not_contact: "This client asked not to be contacted. Only a manager can allow contact again.",
  wrong_number_unverified:
    "Confirm that someone answered and said it is the wrong number; otherwise choose Phone off or No answer.",
  reason_required: "Choose why the client is not interested, or that the reason is not known.",
  duplicate_report: "You saved the same report a moment ago, so it was not saved again.",
  invalid_activity: "Some of the activity's details aren't valid.",
  failed: "That didn't work. Please try again.",
};

// The database names each refusal in its error message.
export function leadErrorCode(message: string | undefined): LeadErrorCode {
  return LEAD_ERROR_CODES.find((code) => message?.includes(code)) ?? "failed";
}

// Value for a date-and-time box in the viewer's own time zone, and back.
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function fromLocalInput(value: string): string | null {
  if (value.trim() === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// History stores times as the database prints them ("2026-12-10 04:07:18.85+00").
export function parseStoredTime(text: string | null): Date | null {
  if (!text) return null;
  const date = new Date(text.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatWhen(date: Date): string {
  return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

type HistoryEvent = { kind: string; from_value: string | null; to_value: string | null };

// One history entry in plain words. `nameOf` turns a member id into their name.
export function describeEvent(
  event: HistoryEvent,
  nameOf: (userId: string | null) => string,
): string {
  const { kind, from_value: from, to_value: to } = event;
  if (kind === "created") return "Lead added";
  if (kind === "assigned") {
    if (to === null) return `Unassigned (was ${nameOf(from)})`;
    return from === null
      ? `Assigned to ${nameOf(to)}`
      : `Reassigned from ${nameOf(from)} to ${nameOf(to)}`;
  }
  if (kind === "stage_changed") {
    const label = (value: string | null) => (value && isStage(value) ? STAGE_LABELS[value] : "—");
    return `Stage changed from ${label(from)} to ${label(to)}`;
  }
  if (kind === "follow_up_set") {
    const when = parseStoredTime(to);
    return when ? `Follow-up set for ${formatWhen(when)}` : "Follow-up cleared";
  }
  if (kind === "do_not_contact_set") return "Marked do not contact";
  if (kind === "do_not_contact_cleared") return "Contact allowed again";
  if (kind === "updated") return `Details changed: ${(to ?? "").split(",").join(", ")}`;
  return "Change recorded";
}
