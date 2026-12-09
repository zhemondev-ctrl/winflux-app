export const CALL_RECORDINGS_BUCKET = "call-recordings";
export const MAX_RECORDING_BYTES = 50 * 1024 * 1024;

// A shared recording link opens without signing in, for this long. The workspace blocks public
// file storage, so links are time-limited ones made by a team member, never a public address.
export const RECORDING_LINK_DAYS = 7;
export const RECORDING_LINK_SECONDS = RECORDING_LINK_DAYS * 24 * 60 * 60;

export function recordingLinkExpiry(now: Date): Date {
  return new Date(now.getTime() + RECORDING_LINK_SECONDS * 1000);
}

export const DIRECTIONS = ["incoming", "outgoing", "missed"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const DIRECTION_LABELS: Record<Direction, string> = {
  incoming: "Incoming",
  outgoing: "Outgoing",
  missed: "Missed",
};

export function isDirection(value: string): value is Direction {
  return (DIRECTIONS as readonly string[]).includes(value);
}

// Length of a call from the two form boxes; blank boxes count as zero. Null when it isn't a valid length.
export function durationSeconds(minutes: string, seconds: string): number | null {
  const parse = (text: string) => (text.trim() === "" ? 0 : /^\d+$/.test(text.trim()) ? Number(text.trim()) : null);
  const m = parse(minutes);
  const s = parse(seconds);
  if (m === null || s === null || s > 59) return null;
  return m * 60 + s;
}

export function formatDuration(total: number): string {
  if (total <= 0) return "0 sec";
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : "", s ? `${s} sec` : ""].filter(Boolean).join(" ");
}

// Returns why a call can't be saved, or null when it can.
export function callProblem(call: {
  phoneNumber: string;
  minutes: string;
  seconds: string;
  recording?: { name: string; size: number } | null;
}): string | null {
  const phone = call.phoneNumber.trim();
  if (phone === "") return "Enter the phone number.";
  if (!/^\+?[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, "").length < 3) {
    return "The phone number can only contain digits, spaces and + - ( ).";
  }
  if (durationSeconds(call.minutes, call.seconds) === null) {
    return "Enter the call length as whole minutes and seconds (0–59).";
  }
  if (call.recording && call.recording.size > MAX_RECORDING_BYTES) {
    return "The recording is larger than 50 MB.";
  }
  return null;
}

// A search matches the number (ignoring spacing and dashes), the contact, the staff member or the notes.
export function matchesSearch(
  call: { phone_number: string; contact_name: string; staff_name: string; notes: string },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (q === "") return true;
  const digits = q.replace(/\D/g, "");
  if (digits !== "" && call.phone_number.replace(/\D/g, "").includes(digits)) return true;
  return [call.contact_name, call.staff_name, call.notes, call.phone_number].some((text) =>
    text.toLowerCase().includes(q),
  );
}

// Team emails are stored lowercase; null when the text isn't an email address.
export function teamEmail(text: string): string | null {
  const email = text.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}
