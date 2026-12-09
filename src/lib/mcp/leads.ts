// Shared pieces for the lead tools. Every read and write runs as the connected person, so the
// database decides which leads they get and which changes they may make.
import { ToolError, type ToolContext } from "@lovable.dev/mcp-js";
import { LEAD_ERROR_MESSAGES, leadErrorCode } from "@/lib/leads";
import { nextActionLabel, nextActionStatus } from "@/lib/next-action";
import { runtimeEnv, supabaseForUser } from "./supabase";

export const LEAD_COLUMNS =
  "id, full_name, phone_e164, email, source, notes, stage, assigned_to, next_follow_up_at, next_action, last_activity_at, do_not_contact, lost_reason, created_at, updated_at";

type LeadRow = {
  id: string;
  full_name: string;
  phone_e164: string;
  email: string;
  source: string;
  notes: string;
  stage: string;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  next_action: string;
  last_activity_at: string | null;
  do_not_contact: boolean;
  lost_reason: string;
  created_at: string;
  updated_at: string;
};

export function toLeadJson(lead: LeadRow, now: Date) {
  const closed = lead.stage === "won" || lead.stage === "lost";
  return {
    id: lead.id,
    name: lead.full_name,
    phone: lead.phone_e164,
    email: lead.email,
    source: lead.source,
    notes: lead.notes,
    stage: lead.stage,
    owner_id: lead.assigned_to,
    next_action: lead.next_action ? nextActionLabel(lead.next_action) : null,
    next_action_due_at: lead.next_follow_up_at,
    next_action_status: closed ? "closed" : nextActionStatus(lead.next_follow_up_at, now),
    last_contact_at: lead.last_activity_at,
    do_not_contact: lead.do_not_contact,
    lost_reason: lead.lost_reason || null,
    created_at: lead.created_at,
    updated_at: lead.updated_at,
  };
}

export function clientFor(ctx: ToolContext) {
  if (!ctx.isAuthenticated()) throw new ToolError("Sign in to WinFlux to use this tool.");
  return supabaseForUser(ctx);
}

// Turns a database refusal into the same sentence the app shows; details stay in the server log.
export function refuse(operation: string, error: { message: string; code?: string }): never {
  const code = leadErrorCode(error.message);
  if (code === "failed")
    console.error(`[mcp] ${operation} failed [${error.code ?? "?"}]: ${error.message}`);
  throw new ToolError(LEAD_ERROR_MESSAGES[code]);
}

// Key for signing assignment confirmations; read at call time, never at import.
export function confirmSecret(): string {
  const secret = runtimeEnv("MCP_CONFIRM_SECRET")?.trim();
  if (!secret) {
    console.error("[mcp] MCP_CONFIRM_SECRET is not set");
    throw new ToolError("Lead assignment isn't available right now.");
  }
  return secret;
}
