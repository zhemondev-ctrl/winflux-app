import { describe, expect, it } from "vitest";
import {
  describeEvent,
  followUpStatus,
  leadErrorCode,
  leadErrors,
  leadSearchFilter,
  normalizePhone,
  parseStoredTime,
  stageChangeProblem,
} from "@/lib/leads";
import { PHONE_VECTORS } from "./phone-vectors";

const valid = { fullName: "Rahim Traders", phone: "01712345678", email: "", source: "", notes: "" };

describe("lead phone numbers", () => {
  it("stores Bangladesh and international numbers in one form", () => {
    for (const [entered, stored] of PHONE_VECTORS) {
      expect(normalizePhone(entered), entered).toBe(stored);
    }
  });

  it("treats differently typed copies of one number as the same lead", () => {
    const forms = [
      "01712345678",
      "+880 1712-345678",
      "8801712345678",
      "008801712345678",
      "+880 01712 345678",
    ];
    expect(new Set(forms.map(normalizePhone))).toEqual(new Set(["+8801712345678"]));
  });
});

describe("lead details", () => {
  it("accepts a name and a valid phone", () => {
    expect(leadErrors(valid)).toEqual({});
  });

  it("names the field that is wrong", () => {
    expect(leadErrors({ ...valid, fullName: "  " }).fullName).toBeDefined();
    expect(leadErrors({ ...valid, phone: "12345" }).phone).toBeDefined();
    expect(leadErrors({ ...valid, phone: "" }).phone).toBeDefined();
    expect(leadErrors({ ...valid, email: "rahim" }).email).toBeDefined();
    expect(leadErrors({ ...valid, notes: "x".repeat(2001) }).notes).toBeDefined();
  });
});

describe("lead stages", () => {
  it("lets anyone move an open lead, but only a manager reopen a closed one", () => {
    expect(stageChangeProblem("agent", "new", "contacted")).toBeNull();
    expect(stageChangeProblem("agent", "proposal", "won")).toBeNull();
    expect(stageChangeProblem("agent", "won", "contacted")).toContain("manager");
    expect(stageChangeProblem("agent", "lost", "new")).toContain("manager");
    expect(stageChangeProblem("manager", "lost", "new")).toBeNull();
  });
});

describe("follow-ups", () => {
  const now = new Date(2026, 11, 9, 10, 0, 0);
  it("sorts a follow-up into overdue, today, upcoming or none", () => {
    expect(followUpStatus(null, now)).toBe("none");
    expect(followUpStatus(new Date(2026, 11, 9, 9, 59).toISOString(), now)).toBe("overdue");
    expect(followUpStatus(new Date(2026, 11, 9, 23, 30).toISOString(), now)).toBe("today");
    expect(followUpStatus(new Date(2026, 11, 10, 0, 0).toISOString(), now)).toBe("upcoming");
  });
});

describe("lead search", () => {
  it("searches name, email and the stored phone digits", () => {
    expect(leadSearchFilter("  ")).toBeNull();
    expect(leadSearchFilter("rahim")).toBe('full_name.ilike."*rahim*",email.ilike."*rahim*"');
    expect(leadSearchFilter("01712-345")).toContain('phone_e164.ilike."*1712345*"');
  });

  it("cannot be used to smuggle extra filters into the query", () => {
    const filter = leadSearchFilter('x",org_id.neq.(1),a*%_\\') ?? "";
    expect(filter).not.toMatch(/[()%\\]/);
    expect(filter.split(",")).toHaveLength(2);
    expect(filter.match(/"/g)).toHaveLength(4);
  });
});

describe("refusals from the database", () => {
  it("are recognised by name and anything else is a generic failure", () => {
    expect(leadErrorCode("duplicate_lead")).toBe("duplicate_lead");
    expect(leadErrorCode("ERROR: manager_only")).toBe("manager_only");
    expect(leadErrorCode("connection reset")).toBe("failed");
    expect(leadErrorCode(undefined)).toBe("failed");
  });
});

describe("lead history", () => {
  const nameOf = (id: string | null) => (id === "u1" ? "Rima" : id === "u2" ? "Tanvir" : "nobody");
  it("reads assignment, stage and follow-up entries in plain words", () => {
    expect(describeEvent({ kind: "assigned", from_value: null, to_value: "u1" }, nameOf)).toBe(
      "Assigned to Rima",
    );
    expect(describeEvent({ kind: "assigned", from_value: "u1", to_value: "u2" }, nameOf)).toBe(
      "Reassigned from Rima to Tanvir",
    );
    expect(describeEvent({ kind: "assigned", from_value: "u2", to_value: null }, nameOf)).toBe(
      "Unassigned (was Tanvir)",
    );
    expect(
      describeEvent({ kind: "stage_changed", from_value: "new", to_value: "won" }, nameOf),
    ).toBe("Stage changed from New to Won");
    expect(describeEvent({ kind: "follow_up_set", from_value: "x", to_value: null }, nameOf)).toBe(
      "Follow-up cleared",
    );
  });

  it("reads times the way the database stores them", () => {
    expect(parseStoredTime("2026-12-10 04:07:18.85+00")?.toISOString()).toBe(
      "2026-12-10T04:07:18.850Z",
    );
    expect(parseStoredTime(null)).toBeNull();
  });
});
