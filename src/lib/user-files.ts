export const USER_FILES_BUCKET = "user-files";
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

// Returns why a file can't be uploaded, or null when it can.
export function uploadProblem(file: { name: string; size: number }): string | null {
  if (file.size === 0) return `"${file.name}" is empty.`;
  if (file.size > MAX_FILE_BYTES) return `"${file.name}" is larger than 20 MB.`;
  return null;
}

// Storage keys accept a limited character set; a time prefix keeps same-named uploads apart.
export function storagePath(userId: string, fileName: string, now: number): string {
  const safe = fileName.replace(/[^A-Za-z0-9._ -]/g, "_").slice(-150) || "file";
  return `${userId}/${now}-${safe}`;
}

export function displayName(storedName: string): string {
  return storedName.replace(/^\d+-/, "");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
