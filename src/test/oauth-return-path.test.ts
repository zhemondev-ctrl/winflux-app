import { describe, expect, it } from "vitest";
import { oauthReturnPath } from "@/lib/oauth-return-path";

describe("oauthReturnPath", () => {
  it("keeps a local path with its query", () => {
    expect(oauthReturnPath("/.lovable/oauth/consent?authorization_id=abc")).toBe(
      "/.lovable/oauth/consent?authorization_id=abc",
    );
  });

  it("falls back to / for anything that could leave the app", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example/", "login", undefined, 5]) {
      expect(oauthReturnPath(bad)).toBe("/");
    }
  });
});
