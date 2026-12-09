import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { STAGES, leadSearchFilter } from "@/lib/leads";
import { LEAD_COLUMNS, clientFor, refuse, toLeadJson } from "../leads";

export default defineTool({
  name: "list_leads",
  title: "List leads",
  description:
    "List the leads the connected person may see in WinFlux (managers: the whole workspace; agents: their own), newest change first. Optionally filter by stage or search by name or phone.",
  inputSchema: {
    search: z.string().max(120).optional().describe("Part of a name or phone number."),
    stage: z.enum(STAGES).optional().describe("Only leads in this pipeline stage."),
    limit: z.number().int().min(1).max(50).optional().describe("How many to return (default 20)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ search, stage, limit }, ctx) => {
    let query = clientFor(ctx)
      .from("leads")
      .select(LEAD_COLUMNS, { count: "exact" })
      .order("updated_at", { ascending: false })
      .limit(limit ?? 20);
    if (stage) query = query.eq("stage", stage);
    const filter = search ? leadSearchFilter(search) : null;
    if (filter) query = query.or(filter);
    const { data, error, count } = await query;
    if (error) refuse("list_leads", error);
    const now = new Date();
    const leads = (data ?? []).map((lead) => toLeadJson(lead, now));
    const total = count ?? leads.length;
    return {
      content: [
        { type: "text", text: `${leads.length} of ${total} leads.\n${JSON.stringify(leads)}` },
      ],
      structuredContent: { total, leads },
    };
  },
});
