// Display rule only: the address is still loaded for people allowed to see it, so this guards
// against shoulder-surfing and screenshots, not against access.
const DOT = "•";

function maskPart(part: string): string {
  return `${part.slice(0, 1)}${DOT.repeat(3)}`;
}

export function maskEmail(email: string): string {
  const value = email.trim();
  const at = value.lastIndexOf("@");
  if (at <= 0 || at === value.length - 1) return value ? DOT.repeat(5) : "";
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const ending = dot > 0 ? domain.slice(dot) : "";
  return `${maskPart(local)}@${maskPart(host)}${ending}`;
}
