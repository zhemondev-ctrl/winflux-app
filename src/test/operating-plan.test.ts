import { describe, expect, it } from "vitest";
import { buildOperationalPlan, type LeadNode, type PlanInput } from "@/lib/operating-plan";

const now = new Date(2026, 11, 9, 9, 0);
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000).toISOString();
const lead = (id: string, changes: Partial<LeadNode> = {}): LeadNode => ({
  id,
  full_name: `Client ${id}`,
  stage: "contacted",
  assigned_to: "agent-1",
  next_follow_up_at: hours(48),
  next_action: "call_back",
  last_activity_at: hours(-24),
  created_at: hours(-240),
  do_not_contact: false,
  ...changes,
});
const plan = (leads: LeadNode[], changes: Partial<PlanInput> = {}) =>
  buildOperationalPlan({
    leads,
    total: leads.length,
    userId: "manager-1",
    role: "manager",
    now,
    ...changes,
  });
const issues = (leads: LeadNode[], changes: Partial<PlanInput> = {}) =>
  plan(leads, changes).steps.map((step) => `${step.leadId}:${step.issue}`);

describe("operational plan", () => {
  it("leaves closed leads out and counts them", () => {
    const result = plan([lead("won", { stage: "won" }), lead("lost", { stage: "lost" })]);
    expect(result.steps).toEqual([]);
    expect(result.coverage).toMatchObject({ closed: 2, open: 0, onTrack: 0 });
  });

  it("recommends nothing for an open lead with an owner and a next action on time", () => {
    const result = plan([lead("fine")]);
    expect(result.steps).toEqual([]);
    expect(result.coverage).toMatchObject({ open: 1, onTrack: 1 });
  });

  it("diagnoses each lead once, most urgent first", () => {
    expect(
      issues([
        lead("today", { next_follow_up_at: hours(2) }),
        lead("stalled", { last_activity_at: hours(-8 * 24) }),
        lead("late", { next_follow_up_at: hours(-3) }),
        lead("none", { next_follow_up_at: null, next_action: null }),
        lead("escalated", { next_follow_up_at: hours(-30) }),
        lead("unassigned", { assigned_to: null }),
        lead("bad", { stage: "mystery" }),
        lead("late"),
      ]),
    ).toEqual([
      "bad:invalid_data",
      "unassigned:unassigned",
      "escalated:escalated",
      "none:missing_action",
      "late:overdue",
      "stalled:stalled",
      "today:due_today",
    ]);
  });

  it("flags unreadable records instead of guessing", () => {
    const [step] = plan([
      lead("bad", { full_name: " ", next_follow_up_at: "soon", next_action: "dance" }),
    ]).steps;
    expect(step?.issue).toBe("invalid_data");
    expect(step?.flags).toEqual(["missing_name", "invalid_deadline", "invalid_action"]);
    expect(step?.dueAt).toBeNull();
    expect(step?.action).toBeNull();
  });

  it("marks assignment fixes as needing approval and nothing else", () => {
    const steps = plan(
      [
        lead("free", { assigned_to: null }),
        lead("gone", { assigned_to: "left" }),
        lead("late", { next_follow_up_at: hours(-3) }),
      ],
      { activeOwnerIds: ["agent-1"] },
    ).steps;
    expect(steps.map((step) => [step.issue, step.approvalRequired])).toEqual([
      ["unassigned", true],
      ["inactive_owner", true],
      ["overdue", false],
    ]);
    expect(steps[1]?.ownerId).toBe("left");
  });

  it("does not call an owner inactive when the member list is unknown", () => {
    expect(issues([lead("gone", { assigned_to: "left" })])).toEqual([]);
  });

  it("gives an agent only their own leads", () => {
    const result = plan(
      [
        lead("mine", { next_follow_up_at: null }),
        lead("theirs", { assigned_to: "agent-2", next_follow_up_at: null }),
        lead("free", { assigned_to: null }),
      ],
      { role: "agent", userId: "agent-1", activeOwnerIds: [] },
    );
    expect(result.steps.map((step) => step.leadId)).toEqual(["mine"]);
    expect(result.coverage).toMatchObject({ observed: 1, outOfScope: 2 });
  });

  it("suggests no contact for a do-not-contact client", () => {
    const result = plan([lead("dnc", { do_not_contact: true, next_follow_up_at: hours(-30) })]);
    expect(result.steps).toEqual([]);
    expect(result.coverage).toMatchObject({ held: 1, open: 0 });
  });

  it("says when only part of the leads were read", () => {
    expect(plan([lead("a")], { total: 450 }).coverage).toMatchObject({
      partial: true,
      loaded: 1,
      total: 450,
    });
    expect(plan([lead("a")]).coverage.partial).toBe(false);
  });

  it("suggests review times from the existing deadline rules", () => {
    const steps = plan([
      lead("late", { next_follow_up_at: hours(-3) }),
      lead("today", { next_follow_up_at: hours(2) }),
      lead("escalated", { next_follow_up_at: hours(-30) }),
    ]).steps;
    const reviewBy = Object.fromEntries(steps.map((step) => [step.leadId, step.reviewBy]));
    // An overdue action is reviewed before it escalates, 24 hours after its deadline.
    expect(reviewBy).toEqual({ late: hours(21), today: hours(2), escalated: hours(1) });
  });

  it("gives the same plan for the same records and time", () => {
    const leads = [lead("b", { assigned_to: null }), lead("a", { assigned_to: null })];
    expect(plan(leads)).toEqual(plan([...leads].reverse()));
    expect(() => plan(leads, { now: new Date("nope") })).toThrow();
  });
});
