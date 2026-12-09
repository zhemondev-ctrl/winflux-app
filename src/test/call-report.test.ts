import { describe, expect, it } from "vitest";
import {
  closesLead,
  reachedClient,
  reportErrors,
  resultsFor,
  suggestAfter,
  type ReportInput,
} from "@/lib/call-report";

const now = new Date("2026-12-09T05:00:00Z");
const tomorrow = "2026-12-10T05:00:00Z";
const base: ReportInput = {
  channel: "call",
  result: "connected",
  progressed: false,
  summary: "Wants a 1400 sft flat in Bashundhara",
  reason: "",
  verified: false,
  stage: "contacted",
  nextAction: "call_back",
  nextDueAt: tomorrow,
};
const errors = (change: Partial<ReportInput>) => reportErrors({ ...base, ...change }, now);

describe("quick after-call report", () => {
  it("accepts a complete connected report", () => {
    expect(errors({})).toEqual({});
  });

  it("needs a note when the client was connected", () => {
    expect(errors({ summary: "  " })).toEqual({ summary: "noteRequired" });
  });

  it("needs a next action and a deadline while the lead stays open", () => {
    expect(errors({ result: "no_answer", summary: "", nextAction: "", nextDueAt: null })).toEqual({
      nextAction: "nextActionRequired",
      nextDueAt: "deadlineRequired",
    });
    expect(errors({ result: "phone_off", nextDueAt: "2026-12-09T04:00:00Z" })).toEqual({
      nextDueAt: "deadlinePast",
    });
    expect(errors({ result: "phone_off", nextDueAt: "2026-12-24T05:00:00Z" })).toEqual({
      nextDueAt: "deadlineTooFar",
    });
  });

  it("needs the date and time for a callback", () => {
    expect(errors({ result: "callback", summary: "", nextAction: "", nextDueAt: null })).toEqual({
      nextDueAt: "callbackTimeRequired",
    });
    expect(errors({ result: "callback", summary: "", nextAction: "" })).toEqual({});
  });

  it("does not accept a wrong number until someone confirmed it", () => {
    expect(errors({ result: "wrong_number", summary: "" })).toEqual({
      verified: "verifyWrongNumber",
    });
    expect(
      errors({
        result: "wrong_number",
        summary: "",
        verified: true,
        nextAction: "",
        nextDueAt: null,
      }),
    ).toEqual({});
  });

  it("needs a reason, known or unknown, when the client is not interested", () => {
    expect(errors({ result: "not_interested", summary: "" })).toEqual({ reason: "reasonRequired" });
    expect(errors({ result: "not_interested", summary: "", reason: "unknown" })).toEqual({});
    expect(errors({ result: "not_interested", summary: "", reason: "other" })).toEqual({
      summary: "noteRequired",
    });
  });

  it("closes the lead with no next action for terminal results", () => {
    for (const result of ["wrong_number", "not_interested", "do_not_contact"] as const)
      expect(closesLead({ result, stage: "contacted" })).toBe(true);
    expect(closesLead({ result: "phone_off", stage: "contacted" })).toBe(false);
    expect(
      errors({
        result: "do_not_contact",
        summary: "Asked us to stop",
        nextAction: "",
        nextDueAt: null,
      }),
    ).toEqual({});
    expect(errors({ result: "do_not_contact", summary: "" })).toEqual({ summary: "noteRequired" });
  });

  it("keeps phone off and wrong number for phone calls only", () => {
    expect(resultsFor("meeting")).not.toContain("phone_off");
    expect(resultsFor("meeting")).not.toContain("wrong_number");
    expect(errors({ channel: "message", result: "phone_off" })).toEqual({ result: "callOnly" });
  });

  it("counts phone off, no answer and wrong number as not reaching the client", () => {
    expect(reachedClient("phone_off")).toBe(false);
    expect(reachedClient("wrong_number")).toBe(false);
    expect(reachedClient("callback")).toBe(true);
  });

  it("proposes a call back, but never a callback time", () => {
    expect(suggestAfter("callback", false, now)).toEqual({ action: "call_back", dueAt: null });
    expect(suggestAfter("phone_off", false, now).dueAt?.toISOString()).toBe(
      tomorrow.replace("Z", ".000Z"),
    );
    expect(suggestAfter("do_not_contact", false, now)).toEqual({ action: "", dueAt: null });
  });
});
