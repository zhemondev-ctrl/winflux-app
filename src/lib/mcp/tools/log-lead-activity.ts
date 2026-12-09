import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { STAGES } from "@/lib/leads";
import {
  CHANNELS,
  NEXT_ACTIONS,
  NEXT_ACTION_MAX_DAYS,
  OUTCOMES,
  SUMMARY_MAX,
  activityErrors,
} from "@/lib/next-action";
import { clientFor, refuse } from "../leads";

export default defineTool({
  name: "log_lead_activity",
  title: "Log a contact",
  description: `Record a contact with a client on a WinFlux lead and set what happens next. Outcome (did we reach the client) and progressed (did the sale move forward) are separate facts. Unless the stage is won or lost, a next action and a future deadline within ${NEXT_ACTION_MAX_DAYS} days are required. Only state what the user actually told you happened.`,
  inputSchema: {
    lead_id: z.uuid().describe("The lead's id."),
    channel: z.enum(CHANNELS).describe("How the client was contacted."),
    outcome: z.enum(OUTCOMES).describe("Whether the client was reached."),
    progressed: z.boolean().describe("True only if the sale really moved forward."),
    summary: z
      .string()
      .max(SUMMARY_MAX)
      .describe("What was discussed; required when the client was reached."),
    stage: z
      .enum(STAGES)
      .describe("The lead's stage after this contact; repeat the current stage to leave it."),
    next_action: z
      .enum(NEXT_ACTIONS)
      .optional()
      .describe("What must happen next; omit only for won or lost."),
    next_due_at: z.iso
      .datetime({ offset: true })
      .optional()
      .describe("Deadline for the next action, ISO 8601 with time zone."),
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  handler: async (input, ctx) => {
    const nextAction = input.next_action ?? "";
    const nextDueAt = input.next_due_at ?? null;
    const errors = activityErrors({ ...input, nextAction, nextDueAt }, new Date());
    const problem = errors.summary ?? errors.nextAction ?? errors.nextDueAt;
    if (problem) throw new ToolError(problem);
    const { error } = await clientFor(ctx).rpc("lead_log_activity", {
      p_lead_id: input.lead_id,
      p_channel: input.channel,
      p_outcome: input.outcome,
      p_progressed: input.progressed,
      p_summary: input.summary,
      p_stage: input.stage,
      p_next_action: nextAction,
      // The generated types leave out null, which the database accepts for a won or lost lead.
      p_next_due_at: nextDueAt as string,
    });
    if (error) refuse("log_lead_activity", error);
    return {
      content: [{ type: "text", text: "Contact saved and the lead's next action updated." }],
      structuredContent: { ok: true, lead_id: input.lead_id },
    };
  },
});
