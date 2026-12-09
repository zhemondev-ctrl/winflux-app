import { describe, expect, it } from "vitest";
import {
  ASSIGN_CONFIRM_SECONDS,
  readAssignment,
  signAssignment,
  type AssignmentClaim,
} from "@/lib/mcp/assignment-token";

const secret = "test-secret-one";
const now = 1_800_000_000;
const claim: AssignmentClaim = {
  sub: "manager-1",
  lead: "lead-1",
  from: null,
  to: "agent-1",
  exp: now + ASSIGN_CONFIRM_SECONDS,
};

describe("assignment confirmation token", () => {
  it("is accepted from the same caller before it expires", async () => {
    const token = await signAssignment(claim, secret);
    expect(await readAssignment(token, secret, "manager-1", now + 60)).toEqual({ ok: true, claim });
  });

  it("is refused once expired", async () => {
    const token = await signAssignment(claim, secret);
    expect(await readAssignment(token, secret, "manager-1", claim.exp + 1)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("is refused from another account", async () => {
    const token = await signAssignment(claim, secret);
    expect(await readAssignment(token, secret, "agent-1", now)).toEqual({
      ok: false,
      reason: "other_user",
    });
  });

  it("is refused when altered, made up, or signed with another key", async () => {
    const token = await signAssignment(claim, secret);
    const [, signature] = token.split(".");
    const forgedBody = btoa(JSON.stringify({ ...claim, to: "someone-else" })).replace(/=+$/, "");
    const invalid = { ok: false, reason: "invalid" };
    expect(await readAssignment(`${forgedBody}.${signature}`, secret, "manager-1", now)).toEqual(
      invalid,
    );
    expect(await readAssignment("confirm", secret, "manager-1", now)).toEqual(invalid);
    expect(await readAssignment(token, "another-secret", "manager-1", now)).toEqual(invalid);
  });
});
