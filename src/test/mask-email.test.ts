import { describe, expect, it } from "vitest";
import { maskEmail } from "@/lib/mask-email";

describe("maskEmail", () => {
  it("keeps only the first letter of the name and of the provider", () => {
    expect(maskEmail("zhemon.dev@gmail.com")).toBe("z•••@g•••.com");
  });

  it("gives away nothing about the length of the hidden parts", () => {
    expect(maskEmail("ab@x.org")).toBe(maskEmail("abcdefgh@xyzxyz.org"));
  });

  it("shows a one-letter name the same way as a long one", () => {
    expect(maskEmail("a@site.com")).toBe("a•••@s•••.com");
  });

  it("never shows text that is not a full address", () => {
    expect(maskEmail("not-an-email")).toBe("•••••");
    expect(maskEmail("")).toBe("");
  });
});
