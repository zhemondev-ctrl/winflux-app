import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isStage, leadErrorCode, leadErrors, LEAD_LIMITS, type LeadErrorCode } from "@/lib/leads";
import { isReason, isResult, reportErrors } from "@/lib/call-report";
import { activityErrors, isChannel, isNextAction, isOutcome, SUMMARY_MAX } from "@/lib/next-action";

// Every operation runs as the signed-in person. The database derives their organization and role
// from their membership, applies the change and writes its history entry in one transaction.

type Result<T = object> = ({ ok: true } & T) | { ok: false; code: LeadErrorCode };

function refused(
  operation: string,
  error: { message: string; code?: string },
): { ok: false; code: LeadErrorCode } {
  const code = leadErrorCode(error.message);
  if (code === "failed")
    console.error(`[leads] ${operation} failed [${error.code ?? "?"}]: ${error.message}`);
  return { ok: false, code };
}

const details = z
  .object({
    fullName: z.string().max(LEAD_LIMITS.name + 20),
    phone: z.string().max(LEAD_LIMITS.phone + 20),
    email: z.string().max(LEAD_LIMITS.email + 20),
    source: z.string().max(LEAD_LIMITS.source + 20),
    notes: z.string().max(LEAD_LIMITS.notes + 20),
  })
  .refine((input) => Object.keys(leadErrors(input)).length === 0, "invalid_lead");

const instant = z.iso.datetime({ offset: true });
const stage = z.string().refine(isStage, "invalid_stage");

export const createLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    details.and(z.object({ nextFollowUpAt: instant.nullable() })).parse(input),
  )
  .handler(async ({ data, context }): Promise<Result<{ id: string }>> => {
    const { data: id, error } = await context.supabase.rpc("lead_create", {
      p_full_name: data.fullName,
      p_phone: data.phone,
      p_email: data.email,
      p_source: data.source,
      p_notes: data.notes,
      ...(data.nextFollowUpAt ? { p_next_follow_up_at: data.nextFollowUpAt } : {}),
    });
    if (error) return refused("create", error);
    return { ok: true, id };
  });

export const updateLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => details.and(z.object({ leadId: z.uuid() })).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const { error } = await context.supabase.rpc("lead_update", {
      p_lead_id: data.leadId,
      p_full_name: data.fullName,
      p_phone: data.phone,
      p_email: data.email,
      p_source: data.source,
      p_notes: data.notes,
    });
    return error ? refused("update", error) : { ok: true };
  });

export const assignLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ leadId: z.uuid(), assigneeId: z.uuid().nullable() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const { error } = await context.supabase.rpc("lead_assign", {
      p_lead_id: data.leadId,
      // The generated types leave out null, which the database accepts as "unassigned".
      p_assignee: data.assigneeId as string,
    });
    return error ? refused("assign", error) : { ok: true };
  });

export const setLeadStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ leadId: z.uuid(), stage }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    if (!isStage(data.stage)) return { ok: false, code: "invalid_lead" };
    const { error } = await context.supabase.rpc("lead_set_stage", {
      p_lead_id: data.leadId,
      p_stage: data.stage,
    });
    return error ? refused("stage", error) : { ok: true };
  });

export const setLeadFollowUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ leadId: z.uuid(), at: instant.nullable() }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const { error } = await context.supabase.rpc("lead_set_follow_up", {
      p_lead_id: data.leadId,
      // The generated types leave out null, which the database accepts as "no follow-up".
      p_at: data.at as string,
    });
    return error ? refused("follow-up", error) : { ok: true };
  });

// Next Action Engine: records a contact and, in the same transaction, the lead's next action and deadline.
export const logLeadActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        leadId: z.uuid(),
        channel: z.string().refine(isChannel, "invalid_channel"),
        outcome: z.string().refine(isOutcome, "invalid_outcome"),
        progressed: z.boolean(),
        summary: z.string().max(SUMMARY_MAX + 20),
        stage,
        nextAction: z
          .string()
          .refine((value) => value === "" || isNextAction(value), "invalid_action"),
        nextDueAt: instant.nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const { channel, outcome, stage: toStage, nextAction } = data;
    if (!isChannel(channel) || !isOutcome(outcome) || !isStage(toStage))
      return { ok: false, code: "invalid_activity" };
    if (nextAction !== "" && !isNextAction(nextAction))
      return { ok: false, code: "invalid_activity" };
    const errors = activityErrors(
      { ...data, channel, outcome, stage: toStage, nextAction },
      new Date(),
    );
    if (errors.summary) return { ok: false, code: "summary_required" };
    if (errors.nextAction || errors.nextDueAt) return { ok: false, code: "next_action_required" };
    const { error } = await context.supabase.rpc("lead_log_activity", {
      p_lead_id: data.leadId,
      p_channel: channel,
      p_outcome: outcome,
      p_progressed: data.progressed,
      p_summary: data.summary,
      p_stage: toStage,
      p_next_action: nextAction,
      // The generated types leave out null, which the database accepts for a won or lost lead.
      p_next_due_at: data.nextDueAt as string,
    });
    return error ? refused("activity", error) : { ok: true };
  });

// Quick after-call report: the result, its details and the lead's next action are saved together.
// `reportId` is made once per opened form, so a retry or double tap never saves a second report.
export const reportLeadContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        leadId: z.uuid(),
        reportId: z.uuid(),
        channel: z.string().refine(isChannel, "invalid_channel"),
        result: z.string().refine(isResult, "invalid_result"),
        progressed: z.boolean(),
        summary: z.string().max(SUMMARY_MAX + 20),
        reason: z.string().refine((value) => value === "" || isReason(value), "invalid_reason"),
        verified: z.boolean(),
        stage,
        nextAction: z
          .string()
          .refine((value) => value === "" || isNextAction(value), "invalid_action"),
        nextDueAt: instant.nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<Result<{ already: boolean }>> => {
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
    const { data: saved, error } = await context.supabase.rpc("lead_report_contact", {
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
    return error ? refused("report", error) : { ok: true, already: saved === "already_saved" };
  });

// A manager lifts "do not contact"; the database refuses everyone else.
export const allowContactAgain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ leadId: z.uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const { error } = await context.supabase.rpc("lead_clear_do_not_contact", {
      p_lead_id: data.leadId,
    });
    return error ? refused("allow-contact", error) : { ok: true };
  });
