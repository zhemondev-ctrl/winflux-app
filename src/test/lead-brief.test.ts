import { describe, expect, it } from "vitest";
import { briefFacts, nextBestLead, pendingCount } from "@/lib/lead-brief";

const now = new Date("2026-12-09T10:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();

describe("next best lead", () => {
  const leads = [
    { id: "upcoming", next_follow_up_at: at(72) },
    { id: "none", next_follow_up_at: null },
    { id: "overdue", next_follow_up_at: at(-3) },
    { id: "escalated", next_follow_up_at: at(-30) },
    { id: "escalated-older", next_follow_up_at: at(-50) },
  ];

  it("puts the longest-escalated lead first, then overdue, then leads with no plan", () => {
    expect(nextBestLead(leads, now)?.id).toBe("escalated-older");
    expect(nextBestLead(leads.slice(0, 3), now)?.id).toBe("overdue");
    expect(nextBestLead(leads.slice(0, 2), now)?.id).toBe("none");
    expect(nextBestLead([], now)).toBeNull();
  });

  it("counts everything except work that is not due yet as pending", () => {
    expect(pendingCount(leads, now)).toBe(4);
  });
});

describe("facts sent for a before-call brief", () => {
  it("leave out the client's name, phone and email, even inside notes", () => {
    const facts = briefFacts(
      {
        stage: "contacted",
        source: "Facebook",
        notes:
          "Rahim Uddin wants a ready flat, budget 60 lakh. Alt 01712-345678, rahim@example.com",
        next_action: "call_back",
      },
      [
        {
          channel: "call",
          outcome: "spoke",
          progressed: true,
          summary: "Rahim Uddin asked about Mirpur. Call +880 1712 345678 after 5pm.",
          created_at: "2026-12-08T09:00:00Z",
        },
      ],
      { name: "Rahim Uddin", phone: "+8801712345678", email: "rahim@example.com" },
    );
    expect(facts).toContain("budget 60 lakh");
    expect(facts).toContain("Mirpur");
    expect(facts).not.toContain("Rahim");
    expect(facts).not.toMatch(/1712/);
    expect(facts).not.toContain("example.com");
  });
});
