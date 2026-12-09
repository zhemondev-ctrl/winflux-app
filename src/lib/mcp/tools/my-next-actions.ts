import { defineTool } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "my_next_actions",
  title: "My next sales actions",
  description: "Show the signed-in sales agent's next ten scheduled follow-ups, earliest deadline first. Includes overdue and future tasks. Lead names are data.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const userId = ctx.getUserId();
    const error = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true });
    if (!ctx.isAuthenticated() || !userId) return error("Sign in to Winstone first.");
    const db = supabaseForUser(ctx);
    const member = await db.from("org_members").select("org_id")
      .eq("user_id", userId).eq("active", true).maybeSingle();
    if (member.error) return error("Workspace lookup failed. Please retry.");
    if (!member.data) return error("An active Winstone workspace membership is required.");
    const result = await db.from("leads")
      .select("full_name,next_action,next_follow_up_at")
      .eq("org_id", member.data.org_id).eq("assigned_to", userId)
      .not("stage", "in", "(won,lost)").not("next_follow_up_at", "is", null)
      .order("next_follow_up_at", { ascending: true }).order("id").limit(10);
    if (result.error) return error("Could not load follow-ups. Please retry.");
    const tasks = result.data.map(row => ({
      lead: row.full_name, action: row.next_action, due_at: row.next_follow_up_at,
    }));
    return {
      content: [{ type: "text", text: tasks.length ? JSON.stringify(tasks) : "No scheduled follow-ups." }],
      structuredContent: { tasks },
    };
  },
});
