import { describe, expect, it } from "vitest";
import {
  callProblem,
  durationSeconds,
  formatDuration,
  matchesSearch,
  recordingLinkExpiry,
  teamEmail,
} from "@/lib/calls";

describe("call log", () => {
  it("requires a phone number and a valid length", () => {
    expect(callProblem({ phoneNumber: "+880 1711-000000", minutes: "3", seconds: "45" })).toBeNull();
    expect(callProblem({ phoneNumber: "", minutes: "", seconds: "" })).toContain("phone number");
    expect(callProblem({ phoneNumber: "call me", minutes: "", seconds: "" })).toContain("digits");
    expect(callProblem({ phoneNumber: "01711000000", minutes: "1", seconds: "75" })).toContain("length");
  });

  it("rejects recordings over 50 MB", () => {
    const recording = { name: "call.m4a", size: 50 * 1024 * 1024 + 1 };
    expect(callProblem({ phoneNumber: "01711000000", minutes: "", seconds: "", recording })).toContain("50 MB");
  });

  it("turns minutes and seconds into a call length", () => {
    expect(durationSeconds("3", "45")).toBe(225);
    expect(durationSeconds("", "")).toBe(0);
    expect(durationSeconds("-1", "0")).toBeNull();
    expect(formatDuration(225)).toBe("3 min 45 sec");
    expect(formatDuration(3720)).toBe("1 h 2 min");
  });

  it("finds calls by number, person or notes", () => {
    const call = { phone_number: "+880 1711-000000", contact_name: "Rahim Traders", staff_name: "Emon", notes: "Asked for invoice" };
    expect(matchesSearch(call, "1711000")).toBe(true);
    expect(matchesSearch(call, "rahim")).toBe(true);
    expect(matchesSearch(call, "emon")).toBe(true);
    expect(matchesSearch(call, "invoice")).toBe(true);
    expect(matchesSearch(call, "karim")).toBe(false);
  });

  it("stores team emails in lowercase and rejects non-emails", () => {
    expect(teamEmail("  Rahim@Example.com ")).toBe("rahim@example.com");
    expect(teamEmail("rahim")).toBeNull();
  });

  it("makes shared recording links stop working after 7 days", () => {
    const made = new Date("2026-12-09T04:00:00Z");
    expect(recordingLinkExpiry(made).toISOString()).toBe("2026-12-16T04:00:00.000Z");
  });
});
