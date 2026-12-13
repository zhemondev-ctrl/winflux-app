import { MAX_FILE_BYTES } from "./user-files";

// Backups contain documents and raster images, never executable or active web content.
export async function validateUploadCopy(name: string, content: Blob): Promise<void> {
  if (!/^[A-Za-z0-9._ -]+$/.test(name) || name === "." || name === "..")
    throw new Error("Invalid backup filename");
  if (content.size === 0 || content.size > MAX_FILE_BYTES)
    throw new Error("Backup files must be between 1 byte and 20 MB");
  const extension = name.split(".").at(-1)?.toLowerCase();
  const bytes = new Uint8Array(await content.slice(0, 16).arrayBuffer());
  const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  let valid = false;
  if (extension === "pdf") valid = starts(0x25, 0x50, 0x44, 0x46, 0x2d);
  if (extension === "png") valid = starts(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10);
  if (extension === "jpg" || extension === "jpeg") valid = starts(0xff, 0xd8, 0xff);
  if (extension === "webp")
    valid =
      starts(0x52, 0x49, 0x46, 0x46) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
  if (extension === "txt" || extension === "csv") {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await content.arrayBuffer());
      valid = true;
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) {
          valid = false;
          break;
        }
      }
    } catch {
      valid = false;
    }
  }
  if (!valid) throw new Error("Backup file type or content is not supported");
}
