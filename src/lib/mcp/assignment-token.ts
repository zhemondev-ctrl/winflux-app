// A lead assignment asked for by an assistant happens in two calls: a preview that changes
// nothing and returns this signed, short-lived token, and a confirmation that presents it. The
// token binds the caller, the lead, its owner at preview time and the new owner, so a
// confirmation cannot be made up, reused by someone else, or applied to a lead that has moved on.

export const ASSIGN_CONFIRM_SECONDS = 120;

export type AssignmentClaim = {
  sub: string;
  lead: string;
  from: string | null;
  to: string;
  exp: number;
};
export type AssignmentRead =
  | { ok: true; claim: AssignmentClaim }
  | { ok: false; reason: "invalid" | "expired" | "other_user" };

const encoder = new TextEncoder();
const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);

export async function signAssignment(claim: AssignmentClaim, secret: string): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(claim)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

function isClaim(value: unknown): value is AssignmentClaim {
  if (value === null || typeof value !== "object") return false;
  const claim = value as Record<string, unknown>;
  return (
    typeof claim["sub"] === "string" &&
    typeof claim["lead"] === "string" &&
    typeof claim["to"] === "string" &&
    (claim["from"] === null || typeof claim["from"] === "string") &&
    typeof claim["exp"] === "number"
  );
}

export async function readAssignment(
  token: string,
  secret: string,
  callerId: string,
  nowSeconds: number,
): Promise<AssignmentRead> {
  const [body, signature, extra] = token.split(".");
  const signed = signature ? fromBase64Url(signature) : null;
  const payload = body ? fromBase64Url(body) : null;
  if (!body || !signed || !payload || extra !== undefined) return { ok: false, reason: "invalid" };
  const genuine = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    signed,
    encoder.encode(body),
  );
  if (!genuine) return { ok: false, reason: "invalid" };
  let claim: unknown;
  try {
    claim = JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (!isClaim(claim)) return { ok: false, reason: "invalid" };
  if (claim.sub !== callerId) return { ok: false, reason: "other_user" };
  if (nowSeconds > claim.exp) return { ok: false, reason: "expired" };
  return { ok: true, claim };
}
