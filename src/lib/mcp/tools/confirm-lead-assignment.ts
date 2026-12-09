import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { LEAD_ERROR_MESSAGES } from "@/lib/leads";
import { readAssignment } from "../assignment-token";
import { clientFor, confirmSecret, refuse } from "../leads";

const REFUSALS = {
  invalid: "That confirmation token isn't valid. Run preview_lead_assignment again.",
  expired: "That confirmation expired and nothing was changed. Run preview_lead_assignment again.",
  other_user: "That confirmation belongs to another account. Run preview_lead_assignment again.",
} as const;

export default defineTool({
  name: "confirm_lead_assignment",
  title: "Confirm a lead assignment",
  description:
    "Managers only. Step 2 of 2: carries out the assignment shown by preview_lead_assignment. Call it only after the user has explicitly confirmed that preview, passing its confirmation_token unchanged. It is refused if the token expired, the lead's owner changed since the preview, or the caller is not a manager. The change is recorded in the lead's history.",
  inputSchema: {
    confirmation_token: z
      .string()
      .min(20)
      .max(2000)
      .describe("The confirmation_token returned by preview_lead_assignment."),
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  handler: async ({ confirmation_token }, ctx) => {
    const supabase = clientFor(ctx);
    const callerId = ctx.getUserId();
    if (!callerId) throw new ToolError("Sign in to WinFlux to use this tool.");
    const read = await readAssignment(
      confirmation_token,
      confirmSecret(),
      callerId,
      Math.floor(Date.now() / 1000),
    );
    if (!read.ok) throw new ToolError(REFUSALS[read.reason]);
    const { lead: leadId, from, to } = read.claim;

    const owner = () => supabase.from("leads").select("assigned_to").eq("id", leadId).maybeSingle();
    const before = await owner();
    if (before.error) refuse("confirm_lead_assignment", before.error);
    if (!before.data) throw new ToolError(LEAD_ERROR_MESSAGES.lead_not_found);
    if ((before.data.assigned_to ?? null) !== from && before.data.assigned_to !== to)
      throw new ToolError(
        "The lead's owner changed since the preview, so nothing was changed. Run preview_lead_assignment again.",
      );

    // The same database function as the app: it checks the caller is a manager of the lead's
    // workspace, makes the change and writes the history entry in one transaction.
    const { error } = await supabase.rpc("lead_assign", { p_lead_id: leadId, p_assignee: to });
    if (error) refuse("confirm_lead_assignment", error);

    const after = await owner();
    if (after.error) refuse("confirm_lead_assignment", after.error);
    if (after.data?.assigned_to !== to)
      throw new ToolError(
        "The assignment was sent but the lead does not show the new owner. Check the lead before trying again.",
      );
    const result = {
      ok: true,
      verified: true,
      lead_id: leadId,
      owner_id: to,
      previous_owner_id: from,
    };
    return {
      content: [{ type: "text", text: "Assigned, and checked in the lead's record." }],
      structuredContent: result,
    };
  },
});
