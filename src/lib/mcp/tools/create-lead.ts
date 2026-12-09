import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { LEAD_LIMITS, leadErrors } from "@/lib/leads";
import { clientFor, refuse } from "../leads";

export default defineTool({
  name: "create_lead",
  title: "Create lead",
  description:
    "Add a new lead to the connected person's WinFlux workspace. Refused when a lead with the same phone number already exists.",
  inputSchema: {
    full_name: z.string().min(1).max(LEAD_LIMITS.name).describe("The client's name."),
    phone: z.string().min(1).max(LEAD_LIMITS.phone).describe("The client's phone number."),
    email: z.string().max(LEAD_LIMITS.email).optional().describe("Email address, if known."),
    source: z.string().max(LEAD_LIMITS.source).optional().describe("Where the lead came from."),
    notes: z.string().max(LEAD_LIMITS.notes).optional().describe("Anything worth remembering."),
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  handler: async (input, ctx) => {
    const details = {
      fullName: input.full_name,
      phone: input.phone,
      email: input.email ?? "",
      source: input.source ?? "",
      notes: input.notes ?? "",
    };
    const problem = Object.values(leadErrors(details))[0];
    if (problem) throw new ToolError(problem);
    const { data: id, error } = await clientFor(ctx).rpc("lead_create", {
      p_full_name: details.fullName,
      p_phone: details.phone,
      p_email: details.email,
      p_source: details.source,
      p_notes: details.notes,
    });
    if (error) refuse("create_lead", error);
    return {
      content: [
        {
          type: "text",
          text: `Lead created (id ${String(id)}). Log a contact to set its next action.`,
        },
      ],
      structuredContent: { lead_id: String(id) },
    };
  },
});
