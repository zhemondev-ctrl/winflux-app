import { describe, expect, it } from "vitest";
import { periodStart, reportFilters, reportMatches } from "@/lib/reports";

describe("report list filters", () => {
  it("defaults to the last 7 days, everyone, newest first", () => {
    expect(reportFilters({})).toEqual({ period: "7", agent: "", result: "", oldestFirst: false });
  });
  it("ignores values that are not real choices", () => {
    expect(
      reportFilters({ period: "99", agent: "not-an-id", result: "hacked", sort: "sideways" }),
    ).toEqual({ period: "7", agent: "", result: "", oldestFirst: false });
  });
  it("keeps valid choices", () => {
    const agent = "7f6fe395-ce00-4d51-bb0b-6617ad25c5f2";
    expect(reportFilters({ period: "30", agent, result: "no_answer", sort: "oldest" })).toEqual({
      period: "30",
      agent,
      result: "no_answer",
      oldestFirst: true,
    });
  });
  it("starts 'today' at local midnight and 'all' has no start", () => {
    const now = new Date(2026, 11, 9, 15, 30);
    expect(periodStart("today", now)).toEqual(new Date(2026, 11, 9));
    expect(periodStart("7", now)).toEqual(new Date(2026, 11, 2, 15, 30));
    expect(periodStart("all", now)).toBeNull();
  });
  it("searches the client name, phone and note", () => {
    const report = {
      summary: "Wants a site visit",
      lead: { full_name: "Rahim Uddin", phone_e164: "+8801711000000" },
    };
    expect(reportMatches(report, "rahim")).toBe(true);
    expect(reportMatches(report, "0171")).toBe(true);
    expect(reportMatches(report, "SITE")).toBe(true);
    expect(reportMatches(report, "karim")).toBe(false);
    expect(reportMatches({ summary: "", lead: null }, "")).toBe(true);
  });
});
