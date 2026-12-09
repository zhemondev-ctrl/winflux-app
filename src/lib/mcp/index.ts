import { auth, defineMcp } from "@lovable.dev/mcp-js";
import confirmLeadAssignmentTool from "./tools/confirm-lead-assignment";
import createLeadTool from "./tools/create-lead";
import getCurrentUserTool from "./tools/get-current-user";
import getLeadTool from "./tools/get-lead";
import listDueWorkTool from "./tools/list-due-work";
import listLeadsTool from "./tools/list-leads";
import logLeadActivityTool from "./tools/log-lead-activity";
import previewLeadAssignmentTool from "./tools/preview-lead-assignment";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "winflux-app",
  title: "WinFlux App",
  version: "0.3.0",
  instructions:
    "Tools for WinFlux, a sales execution system. Callers sign in and act as their own account: managers see their workspace's leads, agents see the leads assigned to them. Read leads and today's due work, add a lead, and log a contact with a client. Every contact on an open lead must end with a next action and a deadline. A manager can give a lead to a team member in two steps: preview_lead_assignment, then, only after the user explicitly confirms the preview, confirm_lead_assignment. Never invent contacts, outcomes or client details; record only what the user tells you.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    getCurrentUserTool,
    listDueWorkTool,
    listLeadsTool,
    getLeadTool,
    createLeadTool,
    logLeadActivityTool,
    previewLeadAssignmentTool,
    confirmLeadAssignmentTool,
  ],
});
