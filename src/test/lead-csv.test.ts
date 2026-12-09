import { describe, expect, it } from "vitest";
import { parseLeadCsv } from "../lib/lead-csv";

describe("lead CSV preview", () => {
  it("handles BOM, CRLF, quoted commas, escaped quotes and multiline notes", () => {
    const rows = parseLeadCsv(
      '\uFEFFname,phone,notes\r\n"Rahim, Md",01711000001,"Said ""yes""\nVisit tomorrow"\r\n',
    );
    expect(rows).toEqual([
      {
        row: 2,
        lead: {
          fullName: "Rahim, Md",
          phone: "+8801711000001",
          notes: 'Said "yes"\nVisit tomorrow',
          email: "",
          source: "",
        },
        problem: null,
      },
    ]);
  });
  it("detects duplicates after normalization without rejecting other rows", () => {
    const rows = parseLeadCsv("name,phone\nA,01711000001\nB,+8801711000001\nC,123\nD,01711000002");
    expect(rows.map((r) => Boolean(r.problem))).toEqual([false, true, true, false]);
  });
  it("does not reserve a number belonging to an invalid row", () => {
    const rows = parseLeadCsv("name,phone\n,01711000001\nValid,01711000001");
    expect(rows[1]!.problem).toBeNull();
  });
  it("rejects missing or ambiguous headers and malformed quoting", () => {
    for (const text of [
      "email,phone\na,01711000001",
      "name,phone,mobile\na,01711000001,01711000002",
      'name,phone\n"a,01711000001',
      'name,phone\n"a"x,01711000001',
    ])
      expect(() => parseLeadCsv(text)).toThrow();
  });
  it("rejects empty, oversized and over-limit files", () => {
    expect(() => parseLeadCsv("name,phone")).toThrow();
    expect(() => parseLeadCsv("a".repeat(1024 * 1024 + 1))).toThrow();
    expect(() => parseLeadCsv("name,phone\n" + "A,01711000001\n".repeat(201))).toThrow();
  });
  it("flags mismatched columns and bad email", () => {
    const rows = parseLeadCsv("name,phone,email\nA,01711000001,bad\nB,01711000002");
    expect(rows.every((r) => r.problem)).toBe(true);
  });
});
