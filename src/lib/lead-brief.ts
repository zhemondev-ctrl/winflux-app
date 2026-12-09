// Guided execution: which lead to work next, and the facts a before-call brief is drawn from.
import { nextActionStatus, type ActionStatus } from "@/lib/next-action";

const URGENCY: ActionStatus[] = ["escalated", "overdue", "today", "none", "upcoming"];

// The single most urgent open lead: latest-running deadlines first, then leads with no plan.
export function nextBestLead<T extends { next_follow_up_at: string | null }>(
  leads: T[],
  now: Date,
): T | null {
  const rank = (lead: T) => URGENCY.indexOf(nextActionStatus(lead.next_follow_up_at, now));
  const time = (lead: T) =>
    lead.next_follow_up_at ? new Date(lead.next_follow_up_at).getTime() : Number.MAX_SAFE_INTEGER;
  return [...leads].sort((a, b) => rank(a) - rank(b) || time(a) - time(b))[0] ?? null;
}

// Work that still needs doing today: late, due today, or without any next action.
export function pendingCount(leads: { next_follow_up_at: string | null }[], now: Date): number {
  return leads.filter((lead) => nextActionStatus(lead.next_follow_up_at, now) !== "upcoming")
    .length;
}

export type BriefLead = { stage: string; source: string; notes: string; next_action: string };
export type BriefContact = {
  channel: string;
  outcome: string;
  result?: string | null;
  reason?: string;
  progressed: boolean;
  summary: string;
  created_at: string;
};
export type CallBrief = {
  known: string[];
  missing: string[];
  script: string;
  expectedAction: string;
};

const digitsOnly = (text: string) => text.replace(/\D/g, "");

// The record as given to the AI. It carries no name, phone number or email: the client's own
// details are removed from the free text too, so the brief is written from the sales facts only.
export function briefFacts(
  lead: BriefLead,
  contacts: BriefContact[],
  identity: { name: string; phone: string; email: string },
): string {
  const phone = digitsOnly(identity.phone).slice(-10);
  const scrub = (text: string) => {
    let clean = text;
    for (const secret of [identity.name.trim(), identity.email.trim()])
      if (secret.length >= 3) clean = clean.split(secret).join("[client]");
    clean = clean.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]");
    return clean.replace(/\+?\d[\d\s().-]{7,}\d/g, (match) =>
      phone.length >= 7 && digitsOnly(match).endsWith(phone) ? "[phone]" : "[number]",
    );
  };
  const lines = [
    `Stage: ${lead.stage}`,
    `Source: ${lead.source.trim() || "not recorded"}`,
    `Planned next action: ${lead.next_action || "none"}`,
    `Notes: ${scrub(lead.notes).trim() || "none"}`,
    contacts.length === 0
      ? "Contacts logged: none (this would be the first contact)"
      : "Contacts logged, newest first:",
    ...contacts.map(
      (contact) =>
        `- ${contact.created_at.slice(0, 10)} ${contact.channel}, ${contact.result ?? contact.outcome}${contact.reason ? ` (${contact.reason})` : ""}, ${contact.progressed ? "sale moved forward" : "no progress"}: ${scrub(contact.summary).trim() || "no summary"}`,
    ),
  ];
  return lines.join("\n").slice(0, 6000);
}

export function isCallBrief(value: unknown): value is CallBrief {
  if (value === null || typeof value !== "object") return false;
  const brief = value as Record<string, unknown>;
  const strings = (list: unknown) =>
    Array.isArray(list) && list.every((item) => typeof item === "string");
  return (
    strings(brief["known"]) &&
    strings(brief["missing"]) &&
    typeof brief["script"] === "string" &&
    typeof brief["expectedAction"] === "string"
  );
}
