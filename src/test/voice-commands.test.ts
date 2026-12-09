import { describe, expect, it } from "vitest";
import {
  CONFIRM_WINDOW_MS,
  matchByName,
  parseIntent,
  respond,
  type Pending,
  type VoiceContext,
  type VoiceLead,
  type VoiceMember,
} from "@/lib/voice-commands";

const now = new Date("2026-12-09T10:00:00Z").getTime();
const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

const karim: VoiceMember = { user_id: "m1", display_name: "Karim Ahmed" };
const karima: VoiceMember = { user_id: "m2", display_name: "Karima Begum" };
const salma: VoiceMember = { user_id: "m3", display_name: "Salma Khatun" };
const rahim: VoiceLead = {
  id: "l1",
  full_name: "Rahim Uddin",
  phone_e164: "+8801712345678",
  assigned_to: "m3",
};
const rahima: VoiceLead = {
  id: "l2",
  full_name: "Rahima Akter",
  phone_e164: "+8801812345678",
  assigned_to: null,
};
const jamal: VoiceLead = {
  id: "l3",
  full_name: "Jamal Hossain",
  phone_e164: "+8801912345678",
  assigned_to: null,
};

const manager: VoiceContext = {
  lang: "en",
  now,
  isManager: true,
  myLeads: [
    { full_name: "Rahim Uddin", next_action: "call_back", next_follow_up_at: at(-30) },
    { full_name: "Jamal Hossain", next_action: "send_offer", next_follow_up_at: at(-2) },
    { full_name: "Rahima Akter", next_action: "", next_follow_up_at: null },
  ],
  openLeads: [rahim, rahima, jamal],
  members: [karim, karima, salma],
};
const agent: VoiceContext = { ...manager, isManager: false };
const keys = (result: { replies: { key: string }[] }) => result.replies.map((reply) => reply.key);

describe("parseIntent", () => {
  it("understands English and Bengali assignment requests", () => {
    expect(parseIntent("Assign Jamal Hossain to Salma.")).toEqual({
      kind: "assign",
      leadText: "jamal hossain",
      memberText: "salma",
    });
    expect(parseIntent("Jamal কে Salma এর কাছে দাও")).toEqual({
      kind: "assign",
      leadText: "jamal",
      memberText: "salma",
    });
    expect(parseIntent("জামালকে সালমার কাছে অ্যাসাইন করো")).toEqual({
      kind: "assign",
      leadText: "জামাল",
      memberText: "সালমা",
    });
  });

  it("treats only the whole phrase as a confirmation or cancellation", () => {
    expect(parseIntent("Confirm")).toEqual({ kind: "confirm" });
    expect(parseIntent("নিশ্চিত করো।")).toEqual({ kind: "confirm" });
    expect(parseIntent("বাতিল")).toEqual({ kind: "cancel" });
    expect(parseIntent("yes").kind).toBe("unknown");
    expect(parseIntent("do not confirm that").kind).toBe("unknown");
    expect(parseIntent("ok confirm and assign everything").kind).toBe("unknown");
  });

  it("reads due and overdue questions and spoken numbers", () => {
    expect(parseIntent("What is due today?").kind).toBe("due");
    expect(parseIntent("আজকের কাজ কী").kind).toBe("due");
    expect(parseIntent("what is overdue").kind).toBe("overdue");
    expect(parseIntent("কোন কাজ বাকি").kind).toBe("overdue");
    expect(parseIntent("২")).toEqual({ kind: "choose", index: 1 });
    expect(parseIntent("number one")).toEqual({ kind: "choose", index: 0 });
  });
});

describe("matchByName", () => {
  it("prefers an exact name, then word starts, then phone digits", () => {
    const leads = [rahim, rahima, jamal];
    const name = (lead: VoiceLead) => lead.full_name;
    const phone = (lead: VoiceLead) => lead.phone_e164;
    expect(matchByName("rahim uddin", leads, name, phone)).toEqual([rahim]);
    expect(matchByName("rahim", leads, name, phone)).toEqual([rahim, rahima]);
    expect(matchByName("01912345678", leads, name, phone)).toEqual([jamal]);
    expect(matchByName("nobody", leads, name, phone)).toEqual([]);
  });
});

describe("respond", () => {
  it("reports the caller's real due work", () => {
    const result = respond(null, parseIntent("what is due today"), manager);
    expect(result.replies[0]).toEqual({
      key: "reply.dueSummary",
      vars: { today: 0, overdue: 1, escalated: 1, none: 1 },
    });
    expect(String(result.replies[1]?.vars?.["list"])).toContain("Rahim Uddin — Call back");
    expect(result.assign).toBeUndefined();
  });

  it("never assigns on the first request, only after a separate confirmation", () => {
    const asked = respond(null, parseIntent("assign jamal to salma"), manager);
    expect(asked.assign).toBeUndefined();
    expect(asked.pending).toMatchObject({ step: "confirm", expiresAt: now + CONFIRM_WINDOW_MS });
    expect(keys(asked)).toEqual(["reply.confirmAsk"]);

    const done = respond(asked.pending, parseIntent("নিশ্চিত করো"), {
      ...manager,
      now: now + 5000,
    });
    expect(done.assign).toEqual({ lead: jamal, member: salma });
    expect(done.pending).toBeNull();
  });

  it("refuses a confirmation after the request expired, and anything said in between", () => {
    const asked = respond(null, parseIntent("assign jamal to salma"), manager);
    const chatter = respond(asked.pending, parseIntent("yes do it"), manager);
    expect(chatter.assign).toBeUndefined();
    expect(keys(chatter)).toEqual(["reply.needConfirm"]);
    const late = respond(asked.pending, parseIntent("confirm"), {
      ...manager,
      now: now + CONFIRM_WINDOW_MS + 1,
    });
    expect(late.assign).toBeUndefined();
    expect(late.pending).toBeNull();
    expect(keys(late)).toEqual(["reply.expired"]);
  });

  it("cancels a pending assignment", () => {
    const asked = respond(null, parseIntent("assign jamal to salma"), manager);
    const cancelled = respond(asked.pending, parseIntent("cancel"), manager);
    expect(cancelled).toEqual({ pending: null, replies: [{ key: "reply.cancelled" }] });
    expect(keys(respond(null, parseIntent("confirm"), manager))).toEqual(["reply.nothingPending"]);
  });

  it("asks which lead and which person when names are ambiguous", () => {
    const leads = respond(null, parseIntent("assign rahim to karim"), manager);
    expect(leads.pending).toMatchObject({ step: "pick_lead", leads: [rahim, rahima] });
    const early = respond(leads.pending, parseIntent("confirm"), manager);
    expect(early.assign).toBeUndefined();
    expect(keys(early)).toEqual(["reply.badChoice"]);

    const people = respond(leads.pending, parseIntent("two"), manager);
    expect(people.pending).toMatchObject({ step: "pick_member", lead: rahima });
    const asked = respond(people.pending, parseIntent("এক"), manager);
    expect(asked.pending).toMatchObject({ step: "confirm", lead: rahima, member: karim });
    expect(asked.assign).toBeUndefined();
  });

  it("does not let an agent start or confirm an assignment", () => {
    const refused = respond(null, parseIntent("assign jamal to salma"), agent);
    expect(refused).toEqual({ pending: null, replies: [{ key: "reply.managerOnly" }] });
    const pending: Pending = {
      step: "confirm",
      lead: jamal,
      member: salma,
      expiresAt: now + CONFIRM_WINDOW_MS,
    };
    const confirmed = respond(pending, parseIntent("confirm"), agent);
    expect(confirmed.assign).toBeUndefined();
    expect(keys(confirmed)).toEqual(["reply.managerOnly"]);
  });

  it("says so when the names match nothing or nothing would change", () => {
    expect(keys(respond(null, parseIntent("assign nobody to salma"), manager))).toEqual([
      "reply.noLead",
    ]);
    expect(keys(respond(null, parseIntent("assign jamal to nobody"), manager))).toEqual([
      "reply.noMember",
    ]);
    const same = respond(null, parseIntent("assign rahim uddin to salma"), manager);
    expect(keys(same)).toEqual(["reply.already"]);
    expect(same.pending).toBeNull();
  });
});
