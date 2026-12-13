// Server-only: sends copies of uploaded files to the owner's connected services.
import { validateUploadCopy } from "./upload-copy-validation";
const DRIVE_GATEWAY = "https://connector-gateway.lovable.dev/google_drive";
const DRIVE_FOLDER_NAME = "Database Starter uploads";
const FOLDER_MIME = "application/vnd.google-apps.folder";

function driveHeaders(): Record<string, string> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const driveKey = process.env["GOOGLE_DRIVE_API_KEY"];
  if (!lovableKey || !driveKey) throw new Error("Google Drive is not connected");
  return { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": driveKey };
}

async function driveJson(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok) {
    throw new Error(`Google Drive request failed [${response.status}]: ${await response.text()}`);
  }
  return (await response.json()) as Record<string, unknown>;
}

async function uploadsFolderId(): Promise<string> {
  const q = `name = '${DRIVE_FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false and 'root' in parents`;
  const found = await driveJson(
    await fetch(
      `${DRIVE_GATEWAY}/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`,
      { headers: driveHeaders() },
    ),
  );
  const files = found["files"];
  const first: unknown = Array.isArray(files) ? files[0] : undefined;
  if (first && typeof first === "object" && "id" in first && typeof first.id === "string") {
    return first.id;
  }
  const created = await driveJson(
    await fetch(`${DRIVE_GATEWAY}/drive/v3/files?fields=id`, {
      method: "POST",
      headers: { ...driveHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: FOLDER_MIME }),
    }),
  );
  if (typeof created["id"] !== "string") throw new Error("Google Drive did not return a folder");
  return created["id"];
}

export async function copyToDrive(file: { name: string; content: Blob; uploadedBy: string }) {
  await validateUploadCopy(file.name, file.content);
  const folderId = await uploadsFolderId();
  const boundary = `upload-${crypto.randomUUID()}`;
  const metadata = {
    name: file.name,
    parents: [folderId],
    description: `Uploaded by ${file.uploadedBy}`,
  };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${file.content.type || "application/octet-stream"}\r\n\r\n`,
    file.content,
    `\r\n--${boundary}--`,
  ]);
  await driveJson(
    await fetch(`${DRIVE_GATEWAY}/upload/drive/v3/files?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { ...driveHeaders(), "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    }),
  );
}

const GITHUB_GATEWAY = "https://connector-gateway.lovable.dev/github";
// "owner/name" of the repository that receives uploads. Empty means GitHub copies are off.
const GITHUB_UPLOADS_REPO: string = "zhemondev-ctrl/winflux-app";

export function githubCopiesEnabled(): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(GITHUB_UPLOADS_REPO);
}

export async function copyToGitHub(file: {
  storedName: string;
  content: Blob;
  uploadedBy: string;
}) {
  await validateUploadCopy(file.storedName, file.content);
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const githubKey = process.env["GITHUB_API_KEY"];
  if (!lovableKey || !githubKey) throw new Error("GitHub is not connected");
  const { Buffer } = await import("node:buffer");
  const path = `uploads/${file.storedName.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(`${GITHUB_GATEWAY}/repos/${GITHUB_UPLOADS_REPO}/contents/${path}`, {
    method: "PUT",
    headers: {
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": githubKey,
    },
    body: JSON.stringify({
      message: `Add upload from ${file.uploadedBy}`,
      content: Buffer.from(await file.content.arrayBuffer()).toString("base64"),
    }),
  });
  if (!response.ok) {
    throw new Error(`GitHub request failed [${response.status}]: ${await response.text()}`);
  }
}
