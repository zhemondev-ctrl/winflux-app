import { leadErrors, normalizePhone, type LeadInput } from "./leads";

export const CSV_MAX_BYTES = 1024 * 1024;
export const CSV_MAX_ROWS = 200;
export type ImportRow = { row: number; lead: LeadInput; problem: string | null };

// RFC-style quoted fields, including escaped quotes, commas and embedded newlines.
export function parseLeadCsv(text: string): ImportRow[] {
  if (new TextEncoder().encode(text).length > CSV_MAX_BYTES)
    throw new Error("CSV must be at most 1 MB.");
  const records: string[][] = [];
  let record: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const pushField = () => {
    record.push(field.trim());
    field = "";
    closed = false;
  };
  const pushRecord = () => {
    pushField();
    if (record.some(Boolean)) records.push(record);
    record = [];
    if (records.length > CSV_MAX_ROWS + 1) throw new Error("Import at most 200 leads at a time.");
  };
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source.charAt(i);
    if (quoted) {
      if (c === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
    } else if (c === ",") pushField();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      pushRecord();
    } else if (c === '"' && field === "" && !closed) quoted = true;
    else if (c === '"' || (closed && !/\s/.test(c))) throw new Error("Malformed CSV quoting.");
    else if (!closed) field += c;
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  pushRecord();
  const header = records.shift()?.map((h) => h.toLowerCase().replace(/[ _-]/g, "")) ?? [];
  const aliases: Record<keyof LeadInput, string[]> = {
    fullName: ["name", "fullname", "নাম"],
    phone: ["phone", "mobile", "phonenumber", "মোবাইল"],
    email: ["email"],
    source: ["source"],
    notes: ["notes"],
  };
  const columns = Object.fromEntries(
    Object.entries(aliases).map(([key, names]) => {
      const matches = header.map((h, i) => (names.includes(h) ? i : -1)).filter((i) => i >= 0);
      if (matches.length > 1) throw new Error(`Duplicate ${key} columns.`);
      return [key, matches[0] ?? -1];
    }),
  ) as Record<keyof LeadInput, number>;
  if (columns.fullName < 0 || columns.phone < 0)
    throw new Error("CSV needs name and phone columns. Optional: email, source, notes.");
  if (!records.length) throw new Error("CSV has no leads.");
  const seen = new Set<string>();
  return records.map((cells, index) => {
    const lead: LeadInput = { fullName: "", phone: "", email: "", source: "", notes: "" };
    for (const key of Object.keys(lead) as (keyof LeadInput)[])
      lead[key] = cells[columns[key]] ?? "";
    let problem =
      cells.length !== header.length
        ? "Column count does not match header."
        : Object.values(leadErrors(lead)).join(" ") || null;
    const phone = normalizePhone(lead.phone);
    if (!problem && phone) {
      if (seen.has(phone)) problem = "Duplicate phone in this CSV.";
      else {
        seen.add(phone);
        lead.phone = phone;
      }
    }
    return { row: index + 2, lead, problem };
  });
}
