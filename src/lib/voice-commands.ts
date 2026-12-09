// Voice and typed requests on Today. Everything here is deterministic: fixed phrases are
// recognised, names are matched against the real lists, and an assignment is only ever returned
// after a separate, explicit confirmation that arrives before the request expires.
import {
  actionLabel,
  formatWhenIn,
  translate,
  type Lang,
  type MessageKey,
  type Vars,
} from "@/lib/i18n";
import { nextActionStatus } from "@/lib/next-action";

export const CONFIRM_WINDOW_MS = 30_000;
export const MAX_CHOICES = 5;

export type VoiceLead = {
  id: string;
  full_name: string;
  phone_e164: string;
  assigned_to: string | null;
};
export type VoiceMember = { user_id: string; display_name: string };
export type DueLead = { full_name: string; next_action: string; next_follow_up_at: string | null };

export type Intent =
  | { kind: "due" | "overdue" | "help" | "confirm" | "cancel" }
  | { kind: "choose"; index: number }
  | { kind: "assign"; leadText: string; memberText: string }
  | { kind: "unknown"; text: string };

const nfc = (text: string) => text.normalize("NFC");
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

// Lower case, Bengali digits as 0-9, punctuation removed, single spaces.
export function normalizeSpeech(text: string): string {
  return nfc(text)
    .toLowerCase()
    .replace(/[০-৯]/g, (digit) => String(BN_DIGITS.indexOf(digit)))
    .replace(/[.,!?;:"'“”‘’।()[\]<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const phrases = (list: string[]) => new Set(list.map(normalizeSpeech));
// Only these whole utterances confirm or cancel; a longer sentence that contains them does not.
const CONFIRM = phrases([
  "confirm",
  "confirm it",
  "yes confirm",
  "নিশ্চিত",
  "নিশ্চিত কর",
  "নিশ্চিত করো",
  "নিশ্চিত করুন",
  "কনফার্ম",
  "কনফার্ম করো",
  "কনফার্ম করুন",
]);
const CANCEL = phrases([
  "cancel",
  "cancel it",
  "no cancel",
  "stop",
  "বাতিল",
  "বাতিল কর",
  "বাতিল করো",
  "বাতিল করুন",
  "ক্যানসেল",
]);
const NUMBER_WORDS: string[][] = [
  ["1", "one", "first", "এক", "প্রথম", "প্রথমটা"],
  ["2", "two", "second", "দুই", "দ্বিতীয়", "দ্বিতীয়টা"],
  ["3", "three", "third", "তিন", "তৃতীয়", "তৃতীয়টা"],
  ["4", "four", "fourth", "চার", "চতুর্থ"],
  ["5", "five", "fifth", "পাঁচ", "পঞ্চম"],
].map((words) => words.map(normalizeSpeech));

const ASSIGN_EN = /^(?:please )?(?:(?:re)?assign|give|transfer|hand over|hand) (.+?) to (.+)$/;
// "<lead> কে <person> (এর কাছে | কে) (অ্যাসাইন করো | দাও | …)"
const ASSIGN_BN = new RegExp(
  nfc(
    "^(.+?)\\s*কে\\s+(.+?)\\s*(?:(?:য়ের|এর|ের|র)?\\s*কাছে|কে)?\\s*" +
      "(?:অ্যাসাইন|এসাইন|এ্যাসাইন|অ্যাসাইন|দায়িত্ব দাও|দায়িত্ব দিন|হস্তান্তর|দাও|দিন)" +
      "\\s*(?:করে দাও|করে দিন|করো|করুন|কর)?$",
  ),
  "u",
);
const OVERDUE_WORDS = ["বাকি", "দেরি", "ওভারডিউ", "পেরিয়ে", "এস্কেলেট"].map(nfc);
const DUE_WORDS = ["আজ", "কাজ", "করণীয়"].map(nfc);

export function parseIntent(text: string): Intent {
  const said = normalizeSpeech(text);
  if (said === "") return { kind: "unknown", text: "" };
  if (CONFIRM.has(said)) return { kind: "confirm" };
  if (CANCEL.has(said)) return { kind: "cancel" };
  const number = said.replace(/^(?:number|option|নম্বর|নাম্বার)\s+/, "");
  const index = NUMBER_WORDS.findIndex((words) => words.includes(number));
  if (index >= 0) return { kind: "choose", index };
  const assign = ASSIGN_EN.exec(said) ?? ASSIGN_BN.exec(said);
  const leadText = assign?.[1]?.trim() ?? "";
  const memberText = assign?.[2]?.trim() ?? "";
  if (leadText !== "" && memberText !== "") return { kind: "assign", leadText, memberText };
  if (/\b(overdue|late|escalated?)\b/.test(said) || OVERDUE_WORDS.some((w) => said.includes(w)))
    return { kind: "overdue" };
  if (/\b(today|due|tasks?|work|agenda)\b/.test(said) || DUE_WORDS.some((w) => said.includes(w)))
    return { kind: "due" };
  if (/\bhelp\b/.test(said) || said.includes(nfc("সাহায্য"))) return { kind: "help" };
  return { kind: "unknown", text: text.trim().slice(0, 80) };
}

// Items whose name matches what was said. An exact name wins outright; otherwise every spoken
// word must start a word of the name (so "rahim" finds "Rahim Uddin"), or the digits must be in
// the phone number.
export function matchByName<T>(
  query: string,
  items: T[],
  nameOf: (item: T) => string,
  phoneOf?: (item: T) => string,
): T[] {
  const said = normalizeSpeech(query);
  if (said === "") return [];
  const exact = items.filter((item) => normalizeSpeech(nameOf(item)) === said);
  if (exact.length > 0) return exact;
  const words = said.split(" ");
  const digits = said.replace(/\D/g, "").replace(/^0+/, "");
  const byPhone = phoneOf !== undefined && digits.length >= 4 && /^[\d +-]+$/.test(said);
  return items.filter((item) => {
    if (byPhone) return phoneOf(item).replace(/\D/g, "").includes(digits);
    const nameWords = normalizeSpeech(nameOf(item)).split(" ");
    return words.every((word) => nameWords.some((nameWord) => nameWord.startsWith(word)));
  });
}

export type Pending =
  | { step: "pick_lead"; leads: VoiceLead[]; memberText: string }
  | { step: "pick_member"; lead: VoiceLead; members: VoiceMember[] }
  | { step: "confirm"; lead: VoiceLead; member: VoiceMember; expiresAt: number };

export type Reply = { key: MessageKey; vars?: Vars };

export type VoiceContext = {
  lang: Lang;
  now: number;
  isManager: boolean;
  // null while a list is still loading.
  myLeads: DueLead[] | null;
  openLeads: VoiceLead[] | null;
  members: VoiceMember[] | null;
};

export type VoiceResult = {
  pending: Pending | null;
  replies: Reply[];
  // Present only after an unexpired, explicit confirmation.
  assign?: { lead: VoiceLead; member: VoiceMember };
};

const say = (pending: Pending | null, key: MessageKey, vars?: Vars): VoiceResult => ({
  pending,
  replies: [vars ? { key, vars } : { key }],
});

function dueReplies(ctx: VoiceContext, overdueOnly: boolean): Reply[] {
  if (ctx.myLeads === null) return [{ key: "reply.leadsNotReady" }];
  if (ctx.myLeads.length === 0) return [{ key: "reply.noLeads" }];
  const now = new Date(ctx.now);
  const by = (status: string) =>
    ctx.myLeads?.filter((lead) => nextActionStatus(lead.next_follow_up_at, now) === status) ?? [];
  const escalated = by("escalated");
  const overdue = by("overdue");
  const today = by("today");
  const none = by("none");
  const late = [...escalated, ...overdue];
  const first = (overdueOnly ? late : [...late, ...today]).slice(0, 3);
  const list = first
    .map((lead) => {
      const when = lead.next_follow_up_at
        ? formatWhenIn(ctx.lang, new Date(lead.next_follow_up_at))
        : "";
      return `${lead.full_name} — ${actionLabel(ctx.lang, lead.next_action)}, ${when}`;
    })
    .join("; ");
  if (overdueOnly) {
    if (late.length === 0) return [{ key: "reply.overdueNone" }];
    return [
      {
        key: "reply.overdueSummary",
        vars: { overdue: late.length, escalated: escalated.length },
      },
      { key: "reply.first", vars: { list } },
    ];
  }
  if (late.length + today.length + none.length === 0) return [{ key: "reply.dueNone" }];
  const summary: Reply = {
    key: "reply.dueSummary",
    vars: {
      today: today.length,
      overdue: overdue.length,
      escalated: escalated.length,
      none: none.length,
    },
  };
  return first.length > 0 ? [summary, { key: "reply.first", vars: { list } }] : [summary];
}

function askConfirm(lead: VoiceLead, member: VoiceMember, ctx: VoiceContext): VoiceResult {
  if (lead.assigned_to === member.user_id)
    return say(null, "reply.already", { lead: lead.full_name, member: member.display_name });
  const current =
    ctx.members?.find((m) => m.user_id === lead.assigned_to)?.display_name ??
    translate(ctx.lang, "reply.unassigned");
  return say(
    { step: "confirm", lead, member, expiresAt: ctx.now + CONFIRM_WINDOW_MS },
    "reply.confirmAsk",
    {
      lead: lead.full_name,
      phone: lead.phone_e164,
      member: member.display_name,
      current,
      seconds: CONFIRM_WINDOW_MS / 1000,
    },
  );
}

function pickMember(lead: VoiceLead, memberText: string, ctx: VoiceContext): VoiceResult {
  const found = matchByName(memberText, ctx.members ?? [], (m) => m.display_name);
  const only = found[0];
  if (!only) return say(null, "reply.noMember", { text: memberText });
  if (found.length === 1) return askConfirm(lead, only, ctx);
  return say(
    { step: "pick_member", lead, members: found.slice(0, MAX_CHOICES) },
    "reply.pickMember",
    { count: found.length, text: memberText },
  );
}

// One step of the conversation: what is now pending, what to say, and whether to assign.
export function respond(pending: Pending | null, intent: Intent, ctx: VoiceContext): VoiceResult {
  switch (intent.kind) {
    case "confirm":
      if (!pending) return say(null, "reply.nothingPending");
      if (pending.step !== "confirm") return say(pending, "reply.badChoice");
      if (ctx.now > pending.expiresAt) return say(null, "reply.expired");
      // The role is checked again here and, decisively, by the database when the change is made.
      if (!ctx.isManager) return say(null, "reply.managerOnly");
      return { pending: null, replies: [], assign: { lead: pending.lead, member: pending.member } };
    case "cancel":
      return say(null, pending ? "reply.cancelled" : "reply.nothingPending");
    case "choose": {
      if (pending?.step === "pick_lead") {
        const lead = pending.leads[intent.index];
        return lead ? pickMember(lead, pending.memberText, ctx) : say(pending, "reply.badChoice");
      }
      if (pending?.step === "pick_member") {
        const member = pending.members[intent.index];
        return member ? askConfirm(pending.lead, member, ctx) : say(pending, "reply.badChoice");
      }
      return say(pending, pending ? "reply.needConfirm" : "reply.nothingPending");
    }
    case "assign": {
      if (!ctx.isManager) return say(null, "reply.managerOnly");
      if (ctx.openLeads === null || ctx.members === null) return say(null, "reply.leadsNotReady");
      const found = matchByName(
        intent.leadText,
        ctx.openLeads,
        (lead) => lead.full_name,
        (lead) => lead.phone_e164,
      );
      const only = found[0];
      if (!only) return say(null, "reply.noLead", { text: intent.leadText });
      if (found.length === 1) return pickMember(only, intent.memberText, ctx);
      return say(
        { step: "pick_lead", leads: found.slice(0, MAX_CHOICES), memberText: intent.memberText },
        "reply.pickLead",
        { count: found.length, text: intent.leadText },
      );
    }
    case "due":
      return { pending, replies: dueReplies(ctx, false) };
    case "overdue":
      return { pending, replies: dueReplies(ctx, true) };
    case "help":
      return say(pending, "reply.help");
    case "unknown":
      return pending?.step === "confirm"
        ? say(pending, "reply.needConfirm")
        : say(pending, "reply.unknown", { text: intent.text });
  }
}
