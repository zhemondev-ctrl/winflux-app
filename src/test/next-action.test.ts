import { describe, expect, it } from "vitest";
import {
  activityErrors,
  executionStats,
  nextActionStatus,
  suggestNext,
  type ActivityInput,
} from "@/lib/next-action";

const now = new Date("2026-12-09T10:00:00Z");
const inHours = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
const spoke: ActivityInput = {
  channel: "call",
  outcome: "spoke",
  progressed: true,
  summary: "Wants a 3-bed flat, asked for the price list.",
  stage: "contacted",
  nextAction: "send_details",
  nextDueAt: inHours(24),
};

describe("Next Action Engine", () => {
  it("accepts a contact that leaves a next action with a deadline", () => {
    expect(activityErrors(spoke, now)).toEqual({});
  });

  it("refuses an open lead without a next action or deadline", () => {
    const errors = activityErrors({ ...spoke, nextAction: "", nextDueAt: null }, now);
    expect(errors.nextAction).toBeDefined();
    expect(errors.nextDueAt).toBeDefined();
  });

  it("refuses a deadline in the past or more than 14 days ahead", () => {
    expect(activityErrors({ ...spoke, nextDueAt: inHours(-1) }, now).nextDueAt).toBeDefined();
    expect(activityErrors({ ...spoke, nextDueAt: inHours(15 * 24) }, now).nextDueAt).toBeDefined();
    expect(
      activityErrors({ ...spoke, nextDueAt: inHours(13 * 24) }, now).nextDueAt,
    ).toBeUndefined();
  });

  it("needs a summary when the client was reached, not when there was no answer", () => {
    expect(activityErrors({ ...spoke, summary: " " }, now).summary).toBeDefined();
    expect(
      activityErrors({ ...spoke, outcome: "no_answer", progressed: false, summary: "" }, now),
    ).toEqual({});
  });

  it("needs no next action when the lead is won or lost", () => {
    expect(
      activityErrors({ ...spoke, stage: "won", nextAction: "", nextDueAt: null }, now),
    ).toEqual({});
  });

  it("proposes a quick retry after no answer", () => {
    const next = suggestNext("no_answer", false, now);
    expect(next.action).toBe("call_back");
    expect(next.dueAt.toISOString()).toBe(inHours(4));
  });

  it("escalates a next action that is more than 24 hours late", () => {
    expect(nextActionStatus(inHours(-25), now)).toBe("escalated");
    expect(nextActionStatus(inHours(-23), now)).toBe("overdue");
    expect(nextActionStatus(null, now)).toBe("none");
    expect(nextActionStatus(inHours(48), now)).toBe("upcoming");
  });

  it("measures progress, not the number of contacts", () => {
    const stats = executionStats([
      { outcome: "spoke", progressed: true },
      { outcome: "spoke", progressed: false },
      { outcome: "no_answer", progressed: false },
      { outcome: "no_answer", progressed: false },
    ]);
    expect(stats).toEqual({ contacts: 4, reached: 2, progressed: 1, progressRate: 25 });
  });
});
