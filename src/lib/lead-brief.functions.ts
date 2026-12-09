import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { briefFacts, type CallBrief } from "@/lib/lead-brief";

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
    const [lead, contacts] = await Promise.all([
      context.supabase
        .from("leads")
        .select("full_name, phone_e164, email, stage, source, notes, next_action")
        .eq("id", data.leadId)
        .maybeSingle(),
      context.supabase
        .from("lead_activities")
        .select("channel, outcome, result, reason, progressed, summary, created_at")
        .eq("lead_id", data.leadId)
        .order("id", { ascending: false })
        .limit(8),
    ]);
    if (lead.error || contacts.error) return { ok: false, reason: "failed" };
    if (!lead.data) return { ok: false, reason: "not_found" };
    const facts = briefFacts(lead.data, contacts.data, {
      name: lead.data.full_name,
      phone: lead.data.phone_e164,
      email: lead.data.email,
    });
    const { draftCallBrief } = await import("@/lib/lead-brief.server");
    return draftCallBrief(facts, data.language);
  });
