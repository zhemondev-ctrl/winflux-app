import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { LEAD_ERROR_MESSAGES } from "@/lib/leads";
import { LEAD_COLUMNS, clientFor, refuse, toLeadJson } from "../leads";

export default defineTool({
  name: "get_lead",
  title: "Get lead",
  description:
    "Return one WinFlux lead with its owner, next action, deadline and the most recent contacts logged with the client.",
  inputSchema: { lead_id: z.uuid().describe("The lead's id, from list_leads or list_due_work.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ lead_id }, ctx) => {
    const supabase = clientFor(ctx);
    const [lead, activities] = await Promise.all([
      supabase.from("leads").select(LEAD_COLUMNS).eq("id", lead_id).maybeSingle(),
      supabase
        .from("lead_activities")
        .select("channel, outcome, progressed, summary, next_action, next_due_at, created_at")
        .eq("lead_id", lead_id)
        .order("id", { ascending: false })
        .limit(20),
    ]);
    if (lead.error) refuse("get_lead", lead.error);
    if (activities.error) refuse("get_lead", activities.error);
    if (!lead.data) throw new ToolError(LEAD_ERROR_MESSAGES.lead_not_found);
    const result = {
      lead: toLeadJson(lead.data, new Date()),
      contacts: (activities.data ?? []).map((activity) => ({
        channel: activity.channel,
        outcome: activity.outcome,
        progressed: activity.progressed,
        summary: activity.summary,
        next_action: activity.next_action,
        next_due_at: activity.next_due_at,
        logged_at: activity.created_at,
      })),
    };
    return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
  },
});
