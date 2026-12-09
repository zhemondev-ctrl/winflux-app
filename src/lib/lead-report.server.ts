// Saves a quick after-call report as the signed-in person. Shared by the web form's server
// function and the phone app's API so both apply the same rules before the database does.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isReason, isResult, reportErrors } from "@/lib/call-report";
import type { ContactReportInput } from "@/lib/lead-report";
import { isStage, leadErrorCode, type LeadErrorCode } from "@/lib/leads";
import { isChannel, isNextAction } from "@/lib/next-action";

export type ContactReportSaved =
  { ok: true; already: boolean } | { ok: false; code: LeadErrorCode };

export async function saveContactReport(
  supabase: SupabaseClient<Database>,
  data: ContactReportInput,
): Promise<ContactReportSaved> {
  const { channel, result, reason, stage: toStage, nextAction } = data;
  if (!isChannel(channel) || !isResult(result) || !isStage(toStage))
    return { ok: false, code: "invalid_activity" };
  if (reason !== "" && !isReason(reason)) return { ok: false, code: "invalid_activity" };
  if (nextAction !== "" && !isNextAction(nextAction))
    return { ok: false, code: "invalid_activity" };
  const errors = reportErrors(
    { ...data, channel, result, reason, stage: toStage, nextAction },
    new Date(),
  );
  if (errors.result) return { ok: false, code: "invalid_activity" };
  if (errors.verified) return { ok: false, code: "wrong_number_unverified" };
  if (errors.reason) return { ok: false, code: "reason_required" };
  if (errors.summary)
    return {
      ok: false,
      code: errors.summary === "noteRequired" ? "summary_required" : "invalid_activity",
    };
  if (errors.nextAction || errors.nextDueAt) return { ok: false, code: "next_action_required" };
  const { data: saved, error } = await supabase.rpc("lead_report_contact", {
    p_lead_id: data.leadId,
    p_report_id: data.reportId,
    p_channel: channel,
    p_result: result,
    p_progressed: data.progressed,
    p_summary: data.summary,
    p_reason: reason,
    p_verified: data.verified,
    p_stage: toStage,
    p_next_action: nextAction,
    ...(data.nextDueAt ? { p_next_due_at: data.nextDueAt } : {}),
  });
  if (error) {
    const code = leadErrorCode(error.message);
    if (code === "failed")
      console.error(`[leads] report failed [${error.code ?? "?"}]: ${error.message}`);
    return { ok: false, code };
  }
  return { ok: true, already: saved === "already_saved" };
}
