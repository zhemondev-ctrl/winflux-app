import { defineTool } from "@lovable.dev/mcp-js";

export default defineTool({
  name: "get_current_user",
  title: "Get current user",
  description: "Return the account the assistant is connected as in Database Starter.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: (_args, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const user = { id: ctx.getUserId() ?? null, email: ctx.getUserEmail() ?? null };
    return {
      content: [{ type: "text", text: `Connected as ${user.email ?? user.id ?? "unknown user"}.` }],
      structuredContent: { user },
    };
  },
});
