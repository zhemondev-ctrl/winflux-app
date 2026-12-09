import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CallBrief } from "@/lib/lead-brief";

type Result =
  { ok: true; brief: CallBrief } | { ok: false; reason: "not_found" | "busy" | "failed" };

// Reads the lead as the signed-in person (so only a lead they may see), strips the client's
// identity and asks the AI for a before-call brief.
export const getCallBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ leadId: z.uuid(), language: z.enum(["en", "bn"]) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const { callBriefFor } = await import("@/lib/mobile-api.server");
    return callBriefFor(context.supabase, data.leadId, data.language);
  });
