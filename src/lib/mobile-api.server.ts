// Server-only helpers for the native Android app's endpoints (src/routes/api/public/mobile).
// The phone holds only its user's own session; every read runs under that session's access rules.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { briefFacts } from "@/lib/lead-brief";
import { draftCallBrief, type BriefResult } from "@/lib/lead-brief.server";

// A database client acting as the caller named by the request's bearer token, or null when the
// token is missing or not a valid signed-in session.
export async function clientForBearer(request: Request): Promise<SupabaseClient<Database> | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (token.split(".").length !== 3 || !url || !key) return null;
  const client = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getClaims(token);
  if (error || !data?.claims.sub) return null;
  return client;
}

export type CallBriefResult = BriefResult | { ok: false; reason: "not_found" };

// Reads the lead as the caller (so only a lead they may see), strips the client's identity and
// asks the AI for a before-call brief.
export async function callBriefFor(
  supabase: SupabaseClient<Database>,
  leadId: string,
  language: "en" | "bn",
): Promise<CallBriefResult> {
  const [lead, contacts] = await Promise.all([
    supabase
      .from("leads")
      .select("full_name, phone_e164, email, stage, source, notes, next_action")
      .eq("id", leadId)
      .maybeSingle(),
    supabase
      .from("lead_activities")
      .select("channel, outcome, result, reason, progressed, summary, created_at")
      .eq("lead_id", leadId)
      .order("id", { ascending: false })
      .limit(8),
  ]);
  if (lead.error || contacts.error) return { ok: false, reason: "failed" };
  if (!lead.data) return { ok: false, reason: "not_found" };
  const facts = briefFacts(lead.data, contacts.data, {
    name: lead.data.full_name,
    phone: lead.data.phone_e164,
    email: lead.data.email,
  });
  return draftCallBrief(facts, language);
}
