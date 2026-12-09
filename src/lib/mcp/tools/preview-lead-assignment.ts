import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { LEAD_ERROR_MESSAGES } from "@/lib/leads";
import { matchByName } from "@/lib/voice-commands";
import { ASSIGN_CONFIRM_SECONDS, signAssignment } from "../assignment-token";
import { clientFor, confirmSecret, refuse } from "../leads";

type Member = { user_id: string; display_name: string; role: string };

export default defineTool({
  name: "preview_lead_assignment",
  title: "Preview a lead assignment",
  description: `Managers only. Step 1 of 2 for giving a WinFlux lead to a team member. Changes nothing: it checks the caller is a manager, finds the lead and the person, and returns what would change plus a confirmation_token valid for ${ASSIGN_CONFIRM_SECONDS} seconds. Show the preview to the user and call confirm_lead_assignment only after the user explicitly confirms it. If several people match the name, it returns them and no token; ask the user which one and call again with assignee_id.`,
  inputSchema: {
    lead_id: z.uuid().describe("The lead's id, from list_leads or list_due_work."),
    assignee_name: z
      .string()
      .max(120)
      .optional()
      .describe("The team member's name as the user said it."),
    assignee_id: z
      .uuid()
      .optional()
      .describe("The team member's id, from an earlier preview that listed several matches."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (input, ctx) => {
    const supabase = clientFor(ctx);
    const callerId = ctx.getUserId();
    if (!callerId) throw new ToolError("Sign in to WinFlux to use this tool.");
    // The role comes from the caller's own membership in the database, never from the request.
    const [role, lead, members] = await Promise.all([
      supabase.rpc("my_org_role"),
      supabase
        .from("leads")
        .select("id, full_name, phone_e164, stage, assigned_to")
        .eq("id", input.lead_id)
        .maybeSingle(),
      supabase.from("org_members").select("user_id, display_name, role").eq("active", true),
    ]);
    if (role.error) refuse("preview_lead_assignment", role.error);
    if (lead.error) refuse("preview_lead_assignment", lead.error);
    if (members.error) refuse("preview_lead_assignment", members.error);
    if (role.data === null) throw new ToolError(LEAD_ERROR_MESSAGES.not_a_member);
    if (role.data !== "manager") throw new ToolError(LEAD_ERROR_MESSAGES.manager_only);
    const row = lead.data;
    if (!row) throw new ToolError(LEAD_ERROR_MESSAGES.lead_not_found);

    const active = (members.data ?? []) as Member[];
    const found = input.assignee_id
      ? active.filter((member) => member.user_id === input.assignee_id)
      : matchByName(input.assignee_name ?? "", active, (member) => member.display_name);
    const person = found[0];
    if (!person) throw new ToolError(LEAD_ERROR_MESSAGES.invalid_assignee);
    const brief = (member: Member) => ({
      id: member.user_id,
      name: member.display_name,
      role: member.role,
    });
    if (found.length > 1) {
      const result = { needs_choice: true, matches: found.slice(0, 10).map(brief) };
      return {
        content: [
          {
            type: "text",
            text: `Several team members match. Ask the user which one, then call again with assignee_id. ${JSON.stringify(result)}`,
          },
        ],
        structuredContent: result,
      };
    }

    const currentOwner = active.find((member) => member.user_id === row.assigned_to);
    const preview = {
      lead: { id: row.id, name: row.full_name, phone: row.phone_e164 },
      current_owner: currentOwner
        ? brief(currentOwner)
        : row.assigned_to
          ? { id: row.assigned_to, name: "an inactive member", role: "" }
          : null,
      new_owner: brief(person),
    };
    if (row.assigned_to === person.user_id) {
      const result = { ...preview, already_assigned: true };
      return {
        content: [
          {
            type: "text",
            text: `${preview.lead.name} is already assigned to ${person.display_name}. Nothing to confirm.`,
          },
        ],
        structuredContent: result,
      };
    }
    const expiresAt = Math.floor(Date.now() / 1000) + ASSIGN_CONFIRM_SECONDS;
    const token = await signAssignment(
      {
        sub: callerId,
        lead: row.id,
        from: row.assigned_to ?? null,
        to: person.user_id,
        exp: expiresAt,
      },
      confirmSecret(),
    );
    const result = {
      ...preview,
      nothing_changed_yet: true,
      confirmation_token: token,
      expires_at: new Date(expiresAt * 1000).toISOString(),
    };
    return {
      content: [
        {
          type: "text",
          text: `Nothing has changed yet. Ask the user to confirm: assign ${preview.lead.name} (${preview.lead.phone}) to ${person.display_name}; current owner: ${preview.current_owner?.name ?? "nobody"}. Only after they say yes, call confirm_lead_assignment with the confirmation_token within ${ASSIGN_CONFIRM_SECONDS} seconds. ${JSON.stringify(result)}`,
        },
      ],
      structuredContent: result,
    };
  },
});
