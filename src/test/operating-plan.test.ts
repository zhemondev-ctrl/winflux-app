import { describe, expect, it } from "vitest";
import { buildOperationalPlan, type LeadNode } from "../lib/operating-plan";

const now = new Date("2026-12-09T09:00:00Z");
const lead = (id: string, changes: Partial<LeadNode> = {}): LeadNode => ({
  id, full_name: id, stage: "contacted", assigned_to: "agent-1",
  next_follow_up_at: "2026-12-08T08:00:00Z", next_action: "call_back",
  last_activity_at: "2026-12-08T08:00:00Z", created_at: "2026-12-01T08:00:00Z",
  ...changes,
});
describe("operating plan", () => {
  it("prioritizes allocation and escalation, excludes closed leads and deduplicates", () => {
    const leads = [lead("late"), lead("none", { assigned_to: null }), lead("closed", {stage:"won"}), lead("late")];
    const plan = buildOperationalPlan({leads,total:3,role:"manager",userId:"manager",now});
    expect(plan.steps.map(s=>s.issue)).toEqual(["unassigned","escalated"]);
    expect(plan.steps[0]?.approvalRequired).toBe(true);
    expect(plan.observed).toBe(3);
  });
  it("restricts agent plans and reports partial snapshots", () => {
    const plan = buildOperationalPlan({leads:[lead("mine"),lead("other",{assigned_to:"agent-2"}),lead("unassigned",{assigned_to:null})],total:5,role:"agent",userId:"agent-1",now});
    expect(plan.steps.map(s=>s.leadId)).toEqual(["mine"]);
    expect(plan.partial).toBe(true);
  });
  it("flags missing action and handles invalid stage without guessing", () => {
    const plan = buildOperationalPlan({leads:[lead("missing",{next_follow_up_at:null}),lead("bad",{stage:"unknown"})],total:2,role:"manager",userId:"manager",now});
    expect(plan.steps.map(s=>s.issue)).toEqual(["invalid_stage","missing_action"]);
  });
  it("does not modify input and is deterministic", () => {
    const leads = Object.freeze([Object.freeze(lead("a"))]);
    const input = {leads,total:1,role:"manager" as const,userId:"manager",now};
    expect(buildOperationalPlan(input)).toEqual(buildOperationalPlan(input));
    expect(leads[0]?.next_action).toBe("call_back");
  });
});
