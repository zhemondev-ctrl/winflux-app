import { describe, expect, it } from "vitest";
import { loginIdProblem, pinErrorCode, pinProblem } from "@/lib/pin-login";

describe("employee ID and PIN rules", () => {
  it("accepts IDs of 4 to 12 letters or numbers, in any case", () => {
    expect(loginIdProblem(" Emon01 ")).toBeNull();
    expect(loginIdProblem("abc")).not.toBeNull();
    expect(loginIdProblem("emon-01")).not.toBeNull();
    expect(loginIdProblem("abcdefghijklm")).not.toBeNull();
  });

  it("accepts only 6-digit PINs that are not trivially guessable", () => {
    expect(pinProblem("482915")).toBeNull();
    expect(pinProblem("48291")).not.toBeNull();
    expect(pinProblem("4829a5")).not.toBeNull();
    expect(pinProblem("111111")).not.toBeNull();
    expect(pinProblem("123456")).not.toBeNull();
  });

  it("names the database's refusal", () => {
    expect(pinErrorCode("ERROR: login_id_taken")).toBe("login_id_taken");
    expect(pinErrorCode("connection reset")).toBe("failed");
  });
});
