import { describe, expect, it } from "vitest";
import {
  avatarPath,
  avatarProblem,
  CALL_HEARTBEAT_MS,
  CALL_SIGNAL_MAX_AGE_SECONDS,
  callState,
  heartbeatAllowed,
  initials,
  listIsStale,
  workFreshness,
} from "@/lib/profile";

const now = new Date("2026-12-09T10:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

describe("profile photo", () => {
  it("accepts only JPG, PNG or WebP up to 2 MB", () => {
    expect(avatarProblem({ type: "image/png", size: 500_000 })).toBeNull();
    expect(avatarProblem({ type: "application/pdf", size: 500_000 })).toBe("type");
    expect(avatarProblem({ type: "image/jpeg", size: 2 * 1024 * 1024 + 1 })).toBe("size");
    expect(avatarProblem({ type: "image/webp", size: 0 })).toBe("size");
  });

  it("is kept inside the person's own folder", () => {
    expect(avatarPath("user-1")).toBe("user-1/profile/avatar");
    expect(initials("ZH Emon")).toBe("ZE");
    expect(initials("  ")).toBe("?");
  });
});

describe("roster freshness", () => {
  it("grades the last recorded work by its age", () => {
    expect(workFreshness(ago(10), now)).toBe("fresh");
    expect(workFreshness(ago(16), now)).toBe("recent");
    expect(workFreshness(ago(24 * 60 + 1), now)).toBe("stale");
    expect(workFreshness(null, now)).toBe("none");
  });

  it("marks the list stale when it has not refreshed for over two and a half minutes", () => {
    expect(listIsStale(now.getTime() - 60_000, now.getTime())).toBe(false);
    expect(listIsStale(now.getTime() - 151_000, now.getTime())).toBe(true);
  });
});

describe("live call status", () => {
  it("is unknown without a device signal", () => {
    expect(callState(null, now)).toBe("unknown");
  });

  it("is unknown once the signal is older than 90 seconds, whatever it said", () => {
    expect(callState({ state: "on_call", reportedAt: ago(1) }, now)).toBe("on_call");
    expect(callState({ state: "on_call", reportedAt: ago(2) }, now)).toBe("unknown");
    expect(callState({ state: "idle", reportedAt: "not a time" }, now)).toBe("unknown");
  });

  it("repeats an on-call signal well inside its 90 seconds, and gives up after 60 minutes", () => {
    expect(CALL_HEARTBEAT_MS).toBeLessThan(CALL_SIGNAL_MAX_AGE_SECONDS * 1000);
    const start = 1_800_000_000_000;
    expect(heartbeatAllowed(start, start + 59 * 60_000)).toBe(true);
    expect(heartbeatAllowed(start, start + 60 * 60_000)).toBe(false);
    expect(heartbeatAllowed(0, start)).toBe(false);
    expect(heartbeatAllowed(Number.NaN, start)).toBe(false);
  });
});
