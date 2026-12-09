// Profile photo and team-roster rules. The roster shows only what was actually recorded, with
// its time; it never guesses what someone is doing right now.

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

// One fixed place per person inside their own private folder, so a new photo replaces the old.
export function avatarPath(userId: string): string {
  return `${userId}/profile/avatar`;
}

export type AvatarProblem = "type" | "size";
export function avatarProblem(file: { type: string; size: number }): AvatarProblem | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size === 0 || file.size > MAX_AVATAR_BYTES) return "size";
  return null;
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

export const FRESH_MINUTES = 15;
export const RECENT_HOURS = 24;
export const ROSTER_WINDOW_DAYS = 7;
export type Freshness = "fresh" | "recent" | "stale" | "none";

// How recent a person's last recorded work is. No record is "none", never "inactive".
export function workFreshness(at: string | null, now: Date): Freshness {
  const time = at ? new Date(at).getTime() : Number.NaN;
  if (Number.isNaN(time)) return "none";
  const age = now.getTime() - time;
  if (age <= FRESH_MINUTES * 60_000) return "fresh";
  return age <= RECENT_HOURS * 3_600_000 ? "recent" : "stale";
}

// A live call status is only ever taken from a signal sent by the person's own signed-in device,
// stamped by the server. Without one, or once it is older than this, the status is unknown.
export const CALL_SIGNAL_MAX_AGE_SECONDS = 90;
// While a call is on, the person's open app repeats the signal this often (well inside the limit above).
export const CALL_HEARTBEAT_MS = 45_000;
// A call nobody ended is no longer repeated after this long, so it stops showing as "on a call".
export const CALL_MAX_MINUTES = 60;
export function heartbeatAllowed(startedAt: number, now: number): boolean {
  return Number.isFinite(startedAt) && startedAt > 0 && now - startedAt < CALL_MAX_MINUTES * 60_000;
}
export type CallSignal = { state: "on_call" | "idle"; reportedAt: string };
export type CallState = "on_call" | "idle" | "unknown";

export function callState(signal: CallSignal | null, now: Date): CallState {
  if (!signal) return "unknown";
  const age = now.getTime() - new Date(signal.reportedAt).getTime();
  if (Number.isNaN(age) || age < -60_000 || age > CALL_SIGNAL_MAX_AGE_SECONDS * 1000)
    return "unknown";
  return signal.state;
}

// The roster list itself is stale when it could not be refreshed for this long.
export const ROSTER_REFRESH_MS = 60_000;
export function listIsStale(updatedAt: number, now: number): boolean {
  return now - updatedAt > 2.5 * ROSTER_REFRESH_MS;
}
