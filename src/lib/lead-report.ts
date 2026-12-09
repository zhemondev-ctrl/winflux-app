// Shape of a quick after-call report as any client (web form or phone app) sends it.
import { z } from "zod";
import { isReason, isResult } from "@/lib/call-report";
import { isStage } from "@/lib/leads";
import { isChannel, isNextAction, SUMMARY_MAX } from "@/lib/next-action";

export const contactReportFields = {
  reportId: z.uuid(),
  channel: z.string().refine(isChannel, "invalid_channel"),
  result: z.string().refine(isResult, "invalid_result"),
  progressed: z.boolean(),
  summary: z.string().max(SUMMARY_MAX + 20),
  reason: z.string().refine((value) => value === "" || isReason(value), "invalid_reason"),
  verified: z.boolean(),
  stage: z.string().refine(isStage, "invalid_stage"),
  nextAction: z.string().refine((value) => value === "" || isNextAction(value), "invalid_action"),
  nextDueAt: z.iso.datetime({ offset: true }).nullable(),
};
export const contactReportInput = z.object({ leadId: z.uuid(), ...contactReportFields });
export type ContactReportInput = z.infer<typeof contactReportInput>;
