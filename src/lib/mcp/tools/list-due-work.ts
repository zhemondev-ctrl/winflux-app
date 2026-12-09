import { defineTool } from "@lovable.dev/mcp-js";
import { LEAD_COLUMNS, clientFor, refuse, toLeadJson } from "../leads";

const ORDER = ["escalated", "overdue", "today", "none", "upcoming"];

export default defineTool({
  name: "list_due_work",
  title: "List due work",
  description:
    "Today's work in WinFlux: the connected person's open leads grouped by next-action status (escalated, overdue, due today, no next action, upcoming).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const userId = ctx.getUserId();
    const supabase = clientFor(ctx);
    if (!userId) return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const { data, error } = await supabase
      .from("leads")
      .select(LEAD_COLUMNS)
      .eq("assigned_to", userId)
      .not("stage", "in", "(won,lost)")
      .order("next_follow_up_at", { ascending: true, nullsFirst: false })
      .limit(100);
    if (error) refuse("list_due_work", error);
    const now = new Date();
    const leads = (data ?? [])
      .map((lead) => toLeadJson(lead, now))
      .sort((a, b) => ORDER.indexOf(a.next_action_status) - ORDER.indexOf(b.next_action_status));
    const counts = ORDER.map(
      (status) => `${status}: ${leads.filter((lead) => lead.next_action_status === status).length}`,
    ).join(", ");
    return {
      content: [{ type: "text", text: `${counts}\n${JSON.stringify(leads)}` }],
      structuredContent: { leads },
    };
  },
});
