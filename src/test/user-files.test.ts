import { describe, expect, it } from "vitest";
import { displayName, MAX_FILE_BYTES, storagePath, uploadProblem } from "@/lib/user-files";

describe("file uploads", () => {
  it("accepts files up to 20 MB and rejects larger or empty ones", () => {
    expect(uploadProblem({ name: "a.pdf", size: 20 * 1024 * 1024 })).toBeNull();
    expect(uploadProblem({ name: "a.pdf", size: MAX_FILE_BYTES + 1 })).toContain("larger than 20 MB");
    expect(uploadProblem({ name: "a.pdf", size: 0 })).toContain("empty");
  });

  it("stores each file inside its owner's folder and shows the original name", () => {
    const path = storagePath("user-1", "Résumé (final).pdf", 1700000000000);
    expect(path.startsWith("user-1/")).toBe(true);
    expect(path.split("/")).toHaveLength(2);
    expect(displayName("1700000000000-report.pdf")).toBe("report.pdf");
  });
});
