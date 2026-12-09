// Employee ID + PIN sign-in rules shared by pages and server functions. The database enforces
// them (drizzle/migrations/0006_agent_identity.sql); this switch turns the feature off everywhere.
export const PIN_LOGIN_ENABLED = true;

export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCK_MINUTES = 15;

export function normalizeLoginId(text: string): string {
  return text.trim().toLowerCase();
}
export function loginIdProblem(text: string): string | null {
  return /^[a-z0-9]{4,12}$/.test(normalizeLoginId(text))
    ? null
    : "The ID is 4 to 12 letters or numbers.";
}
// Same rule as the database function `pin_is_acceptable`; change both together.
export function pinProblem(pin: string): string | null {
  if (!/^[0-9]{6}$/.test(pin)) return "The PIN is exactly 6 digits.";
  if (/^(.)\1{5}$/.test(pin) || ["123456", "654321", "012345", "543210"].includes(pin))
    return "Choose a PIN that is harder to guess.";
  return null;
}

export type PinCode =
  | "not_enabled"
  | "invalid"
  | "locked"
  | "manager_only"
  | "invalid_member"
  | "invalid_login_id"
  | "weak_pin"
  | "login_id_taken"
  | "no_login_id"
  | "failed";

export const PIN_MESSAGES: Record<PinCode, string> = {
  not_enabled: "Signing in with an ID and PIN is not turned on yet.",
  invalid: "The ID or PIN is not correct.",
  locked: `Too many wrong tries. This ID is locked for ${PIN_LOCK_MINUTES} minutes.`,
  manager_only: "Only a manager can set sign-in IDs.",
  invalid_member: "That person isn't an active member of your workspace.",
  invalid_login_id: "The ID is 4 to 12 letters or numbers.",
  weak_pin: "Choose a 6-digit PIN that is harder to guess and different from the old one.",
  login_id_taken: "Another person already uses that ID.",
  no_login_id: "You don't have a sign-in ID yet. Ask your manager.",
  failed: "That didn't work. Please try again.",
};

const DB_CODES: PinCode[] = [
  "manager_only",
  "invalid_member",
  "invalid_login_id",
  "weak_pin",
  "login_id_taken",
  "no_login_id",
];
export function pinErrorCode(message: string | undefined): PinCode {
  return DB_CODES.find((code) => message?.includes(code)) ?? "failed";
}

// A random 6-digit starting PIN that passes the rules, for a manager to hand over.
export function randomPin(): string {
  for (;;) {
    const numbers = crypto.getRandomValues(new Uint32Array(1));
    const pin = String((numbers[0] ?? 0) % 1_000_000).padStart(6, "0");
    if (pinProblem(pin) === null) return pin;
  }
}
