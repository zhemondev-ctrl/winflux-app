import { describe, expect, it } from "vitest";
import { isMemberRole, memberNameProblem, teamErrorCode } from "@/lib/team";

describe("team member rules", () => {
  it("needs a name of at most 120 characters", () => {
    expect(memberNameProblem("  ")).not.toBeNull();
    expect(memberNameProblem("x".repeat(121))).not.toBeNull();
    expect(memberNameProblem("Monisha Biswas")).toBeNull();
  });
  it("accepts only agent or manager as a role", () => {
    expect(isMemberRole("agent")).toBe(true);
    expect(isMemberRole("manager")).toBe(true);
    expect(isMemberRole("owner")).toBe(false);
  });
  it("names the database's refusals", () => {
    expect(teamErrorCode("manager_only")).toBe("manager_only");
    expect(teamErrorCode("cannot_change_self")).toBe("cannot_change_self");
    expect(teamErrorCode("something else")).toBe("failed");
  });
});
