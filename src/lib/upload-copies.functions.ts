import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { displayName, USER_FILES_BUCKET } from "./user-files";
import { copyToDrive, copyToGitHub, githubCopiesEnabled } from "./upload-copies.server";
import { validateUploadCopy } from "./upload-copy-validation";

// After a file is uploaded, sends a copy to the owner's connected services.
// Returns the names of the services that could not take it.
export const saveUploadCopies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ storedName: z.string().min(1).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    // Only a plain file name inside the caller's own folder: never a path into someone else's.
    if (data.storedName.includes("/")) throw new Error("Invalid file");
    const { data: content, error } = await context.supabase.storage
      .from(USER_FILES_BUCKET)
      .download(`${context.userId}/${data.storedName}`);
    if (error || !content) throw new Error("The uploaded file could not be read");
    await validateUploadCopy(data.storedName, content);

    const email = context.claims["email"];
    const uploadedBy = typeof email === "string" ? email : context.userId;
    const failed: string[] = [];
    try {
      await copyToDrive({ name: displayName(data.storedName), content, uploadedBy });
    } catch (err) {
      console.error("Copy to Google Drive failed", err);
      failed.push("Google Drive");
    }
    if (githubCopiesEnabled()) {
      try {
        await copyToGitHub({ storedName: data.storedName, content, uploadedBy });
      } catch (err) {
        console.error("Copy to GitHub failed", err);
        failed.push("GitHub");
      }
    }
    return { failed };
  });
