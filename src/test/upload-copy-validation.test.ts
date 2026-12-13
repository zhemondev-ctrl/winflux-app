import { Blob as NodeBlob } from "node:buffer";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { validateUploadCopy } from "@/lib/upload-copy-validation";
import { copyToDrive, copyToGitHub } from "@/lib/upload-copies.server";
import { MAX_FILE_BYTES } from "@/lib/user-files";

beforeEach(() => vi.stubGlobal("Blob", NodeBlob));
afterEach(() => vi.unstubAllGlobals());
describe("backup file validation", () => {
  it("rejects empty backup files", async () => {
    await expect(validateUploadCopy("a.txt", new Blob([]))).rejects.toThrow();
  });
  it("rejects files over the existing 20 MB limit", async () => {
    await expect(
      validateUploadCopy("a.txt", new Blob([new Uint8Array(MAX_FILE_BYTES + 1)])),
    ).rejects.toThrow();
  });
  it("accepts text exactly at the existing 20 MB limit", async () => {
    await expect(
      validateUploadCopy("a.txt", new Blob(["a".repeat(MAX_FILE_BYTES)])),
    ).resolves.toBeUndefined();
  });
  it("rejects executable files even with a forged image MIME", async () => {
    await expect(
      validateUploadCopy("a.exe", new Blob(["MZ"], { type: "image/png" })),
    ).rejects.toThrow();
  });
  it("rejects forged raster image extensions", async () => {
    await expect(validateUploadCopy("a.png", new Blob(["MZ executable"]))).rejects.toThrow();
  });
  it("rejects paths outside the intended filename", async () => {
    await expect(validateUploadCopy("../a.csv", new Blob(["a,b"]))).rejects.toThrow();
  });
  it("rejects binary files disguised as text", async () => {
    await expect(
      validateUploadCopy("a.txt", new Blob([new Uint8Array([0, 1, 2])])),
    ).rejects.toThrow();
  });
  it("accepts Bengali CSV", async () => {
    await expect(
      validateUploadCopy("1-leads.csv", new Blob(["নাম,ফোন\nরহিম,01700000000"])),
    ).resolves.toBeUndefined();
  });
  it("accepts a PDF signature", async () => {
    await expect(validateUploadCopy("a.pdf", new Blob(["%PDF-1.7\n"]))).resolves.toBeUndefined();
  });
  it.each(["drive", "github"])(
    "blocks unchecked content before any %s request",
    async (service) => {
      const request = vi.fn();
      vi.stubGlobal("fetch", request);
      const content = new Blob(["MZ malicious"]);
      const action =
        service === "drive"
          ? copyToDrive({ name: "bad.exe", content, uploadedBy: "test" })
          : copyToGitHub({ storedName: "bad.exe", content, uploadedBy: "test" });
      await expect(action).rejects.toThrow();
      expect(request).not.toHaveBeenCalled();
    },
  );
});
