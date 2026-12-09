import { auth, defineMcp } from "@lovable.dev/mcp-js";
import myNextActions from "./tools/my-next-actions";
import getCurrentUserTool from "./tools/get-current-user";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "winstone-sales",
  title: "Winstone Sales",
  version: "0.1.0",
  instructions:
    "Tools for Winstone sales agents. Use my_next_actions for the caller’s scheduled follow-ups. Callers sign in and act as their own account. Use `get_current_user` to check which account is connected.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [getCurrentUserTool, myNextActions],
});
