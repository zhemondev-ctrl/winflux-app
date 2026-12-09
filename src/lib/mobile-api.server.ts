// The phone app's API (version 1). Every route runs as the signed-in person: the database decides
// which rows they get and which changes they may make, exactly as it does for the web app. The
// service-role client is never used here; ID + PIN sign-in reuses `signInWithPin`.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { briefFacts } from "@/lib/lead-brief";
import type { BriefResult } from "@/lib/lead-brief.server";
import { contactReportFields } from "@/lib/lead-report";
import { isStage, isUuid, leadErrorCode, leadSearchFilter } from "@/lib/leads";
import { executionStats } from "@/lib/next-action";
import {
  loginIdProblem,
  normalizeLoginId,
  PIN_LOGIN_ENABLED,
  pinErrorCode,
  pinProblem,
  signInState,
} from "@/lib/pin-login";

type Client = SupabaseClient<Database>;
type Caller = { supabase: Client; userId: string; token: string };

const LEAD_COLUMNS =
  "id, full_name, phone_e164, email, source, notes, stage, assigned_to, next_follow_up_at, next_action, last_activity_at, do_not_contact, lost_reason, updated_at";
const MAX_BODY = 20_000;

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const refuse = (status: number, code: string) => json(status, { ok: false, code });

function visitorClient(token?: string): Client | null {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Who is calling, proven by their own session token. Null means "not signed in".
async function caller(request: Request): Promise<Caller | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token.split(".").length !== 3) return null;
  const supabase = visitorClient(token);
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getClaims(token);
  const userId = data?.claims.sub;
  if (error || typeof userId !== "string" || data?.claims["is_anonymous"] === true) return null;
  return { supabase, userId, token };
}

async function body(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

const loginId = z
  .string()
  .max(40)
  .refine((value) => loginIdProblem(value) === null);
const anyPin = z.string().regex(/^[0-9]{6}$/);

async function signIn(request: Request): Promise<Response> {
  if (!PIN_LOGIN_ENABLED) return refuse(403, "not_enabled");
  const input = z.object({ loginId, pin: anyPin }).safeParse(await body(request));
  // A badly shaped ID or PIN gets the same answer as a wrong one.
  if (!input.success) return refuse(401, "invalid");
  const { signInWithPin } = await import("@/lib/pin-login.server");
  const opened = await signInWithPin(normalizeLoginId(input.data.loginId), input.data.pin);
  if (!opened.ok)
    return refuse(
      opened.code === "locked" ? 429 : opened.code === "failed" ? 500 : 401,
      opened.code,
    );
  return json(200, opened);
}

async function refresh(request: Request): Promise<Response> {
  const input = z
    .object({ refreshToken: z.string().min(1).max(4000) })
    .safeParse(await body(request));
  const visitor = visitorClient();
  if (!input.success || !visitor) return refuse(401, "unauthorized");
  const { data } = await visitor.auth.refreshSession({ refresh_token: input.data.refreshToken });
  if (!data.session) return refuse(401, "unauthorized");
  return json(200, {
    ok: true,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  });
}

async function signOut(who: Caller): Promise<Response> {
  // Ends this session on the server so its refresh token stops working.
  const { error } = await who.supabase.auth.admin.signOut(who.token, "local");
  if (error) console.error(`[mobile] sign-out failed: ${error.message}`);
  return json(200, { ok: true });
}

async function changePin(who: Caller, request: Request): Promise<Response> {
  if (!PIN_LOGIN_ENABLED) return refuse(403, "not_enabled");
  const input = z
    .object({ current: anyPin, next: z.string().refine((value) => pinProblem(value) === null) })
    .safeParse(await body(request));
  if (!input.success) return refuse(422, "weak_pin");
  const { data: verdict, error } = await who.supabase.rpc("agent_login_change_pin", {
    p_current: input.data.current,
    p_new: input.data.next,
  });
  if (error) return refuse(422, pinErrorCode(error.message));
  if (verdict === "ok") return json(200, { ok: true });
  return verdict === "locked"
    ? refuse(429, "locked")
    : refuse(422, verdict === "expired" ? "expired" : "invalid");
}

async function sessionState(who: Caller) {
  const { data, error } = await who.supabase.rpc("my_sign_in_state");
  return error ? null : signInState(data);
}

async function me(who: Caller): Promise<Response> {
  const state = await sessionState(who);
  if (!state) return refuse(500, "failed");
  const { data, error } = await who.supabase
    .from("org_members")
    .select("role, display_name, organizations(name)")
    .eq("user_id", who.userId)
    .eq("active", true)
    .maybeSingle();
  if (error) return refuse(500, "failed");
  return json(200, {
    ok: true,
    userId: who.userId,
    signInState: state,
    membership: data
      ? { role: data.role, displayName: data.display_name, orgName: data.organizations?.name ?? "" }
      : null,
  });
}

async function today(who: Caller): Promise<Response> {
  const now = new Date();
  // "Today" starts at midnight in Bangladesh (UTC+6), where the team works.
  const dayStart = new Date(now.getTime() + 6 * 3_600_000);
  dayStart.setUTCHours(0, 0, 0, 0);
  const since = new Date(dayStart.getTime() - 6 * 3_600_000).toISOString();
  const [leads, contacts] = await Promise.all([
    who.supabase
      .from("leads")
      .select(LEAD_COLUMNS)
      .eq("assigned_to", who.userId)
      .not("stage", "in", "(won,lost)")
      .order("next_follow_up_at", { ascending: true, nullsFirst: false })
      .limit(300),
    who.supabase
      .from("lead_activities")
      .select("id", { count: "exact", head: true })
      .eq("actor_id", who.userId)
      .gte("created_at", since),
  ]);
  if (leads.error || contacts.error) return refuse(500, "failed");
  return json(200, {
    ok: true,
    serverTime: now.toISOString(),
    contactsToday: contacts.count ?? 0,
    leads: leads.data,
  });
}

async function leadList(who: Caller, url: URL): Promise<Response> {
  let query = who.supabase
    .from("leads")
    .select(LEAD_COLUMNS)
    .order("updated_at", { ascending: false })
    .limit(200);
  const stage = url.searchParams.get("stage") ?? "";
  if (isStage(stage)) query = query.eq("stage", stage);
  const search = leadSearchFilter((url.searchParams.get("q") ?? "").slice(0, 80));
  if (search) query = query.or(search);
  const { data, error } = await query;
  return error ? refuse(500, "failed") : json(200, { ok: true, leads: data });
}

async function leadDetail(who: Caller, leadId: string): Promise<Response> {
  const [lead, activities] = await Promise.all([
    who.supabase.from("leads").select(LEAD_COLUMNS).eq("id", leadId).maybeSingle(),
    who.supabase
      .from("lead_activities")
      .select(
        "id, actor_id, channel, outcome, result, reason, progressed, summary, next_action, next_due_at, created_at",
      )
      .eq("lead_id", leadId)
      .order("id", { ascending: false })
      .limit(50),
  ]);
  if (lead.error || activities.error) return refuse(500, "failed");
  // A lead of another agent or organization looks exactly like one that does not exist.
  if (!lead.data) return refuse(404, "lead_not_found");
  return json(200, { ok: true, lead: lead.data, activities: activities.data });
}

async function report(who: Caller, leadId: string, request: Request): Promise<Response> {
  const input = z.object(contactReportFields).safeParse(await body(request));
  if (!input.success) return refuse(422, "invalid_activity");
  const { saveContactReport } = await import("@/lib/lead-report.server");
  const saved = await saveContactReport(who.supabase, { leadId, ...input.data });
  if (saved.ok) return json(200, saved);
  return refuse(
    saved.code === "lead_not_found" ? 404 : saved.code === "failed" ? 500 : 422,
    saved.code,
  );
}

async function brief(who: Caller, leadId: string, request: Request): Promise<Response> {
  const input = z.object({ language: z.enum(["en", "bn"]) }).safeParse(await body(request));
  if (!input.success) return refuse(422, "invalid_input");
  const [lead, contacts] = await Promise.all([
    who.supabase
      .from("leads")
      .select("full_name, phone_e164, email, stage, source, notes, next_action")
      .eq("id", leadId)
      .maybeSingle(),
    who.supabase
      .from("lead_activities")
      .select("channel, outcome, result, reason, progressed, summary, created_at")
      .eq("lead_id", leadId)
      .order("id", { ascending: false })
      .limit(8),
  ]);
  if (lead.error || contacts.error) return refuse(500, "failed");
  if (!lead.data) return refuse(404, "lead_not_found");
  const facts = briefFacts(lead.data, contacts.data, {
    name: lead.data.full_name,
    phone: lead.data.phone_e164,
    email: lead.data.email,
  });
  const { draftCallBrief } = await import("@/lib/lead-brief.server");
  const drafted = await draftCallBrief(facts, input.data.language);
  // "unavailable" is the truthful answer when the AI service cannot be reached.
  return drafted.ok
    ? json(200, { ok: true, brief: drafted.brief })
    : refuse(503, drafted.reason === "busy" ? "ai_busy" : "ai_unavailable");
}

async function reports(who: Caller): Promise<Response> {
  const { data, error } = await who.supabase
    .from("lead_activities")
    .select(
      "id, lead_id, actor_id, channel, result, outcome, progressed, summary, next_action, next_due_at, created_at, lead:leads(full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  return error ? refuse(500, "failed") : json(200, { ok: true, reports: data });
}

async function intelligence(who: Caller): Promise<Response> {
  const since = new Date(Date.now() - 7 * 24 * 3_600_000).toISOString();
  const [summary, recent] = await Promise.all([
    who.supabase.rpc("lead_summary"),
    who.supabase
      .from("lead_activities")
      .select("outcome, progressed")
      .gte("created_at", since)
      .limit(1000),
  ]);
  if (summary.error || recent.error) return refuse(500, "failed");
  return json(200, { ok: true, summary: summary.data, last7Days: executionStats(recent.data) });
}

// Manager commands. The role is never read from the request: the database refuses anyone who is
// not an active manager of the lead's organization.
async function team(who: Caller): Promise<Response> {
  const { data: role } = await who.supabase.rpc("my_org_role");
  if (role !== "manager") return refuse(403, "manager_only");
  const { data, error } = await who.supabase
    .from("org_members")
    .select("user_id, display_name, role, active")
    .order("display_name");
  return error ? refuse(500, "failed") : json(200, { ok: true, members: data });
}

async function assign(who: Caller, leadId: string, request: Request): Promise<Response> {
  const input = z
    .object({ assigneeId: z.uuid().nullable(), confirmed: z.literal(true) })
    .safeParse(await body(request));
  if (!input.success) return refuse(422, "confirmation_required");
  const { error } = await who.supabase.rpc("lead_assign", {
    p_lead_id: leadId,
    p_assignee: input.data.assigneeId as string,
  });
  if (!error) return json(200, { ok: true });
  const code = leadErrorCode(error.message);
  return refuse(code === "manager_only" ? 403 : code === "lead_not_found" ? 404 : 422, code);
}

export async function handleMobileRequest(request: Request, path: string): Promise<Response> {
  try {
    const url = new URL(request.url);
    const parts = path.split("/").filter(Boolean);
    const route = `${request.method} ${parts.join("/")}`;
    if (route === "POST session/sign-in") return await signIn(request);
    if (route === "POST session/refresh") return await refresh(request);

    const who = await caller(request);
    if (!who) return refuse(401, "unauthorized");
    if (route === "POST session/sign-out") return await signOut(who);
    if (route === "POST session/change-pin") return await changePin(who, request);
    if (route === "GET me") return await me(who);

    // Everything below is work data. A session that still has its starting PIN, or whose PIN was
    // reset or expired, is told so; the database would return nothing to it anyway.
    const state = await sessionState(who);
    if (!state) return refuse(500, "failed");
    if (state !== "ok") return refuse(403, state);

    if (route === "GET today") return await today(who);
    if (route === "GET leads") return await leadList(who, url);
    if (route === "GET reports") return await reports(who);
    if (route === "GET intelligence") return await intelligence(who);
    if (route === "GET team") return await team(who);
    const [first, leadId, action] = parts;
    if (first === "leads" && leadId && isUuid(leadId)) {
      if (request.method === "GET" && !action) return await leadDetail(who, leadId);
      if (request.method === "POST" && action === "report")
        return await report(who, leadId, request);
      if (request.method === "POST" && action === "brief") return await brief(who, leadId, request);
      if (request.method === "POST" && action === "assign")
        return await assign(who, leadId, request);
    }
    return refuse(404, "not_found");
  } catch (error) {
    console.error(
      `[mobile] ${request.method} ${path} failed: ${error instanceof Error ? error.message : "unknown"}`,
    );
    return refuse(500, "failed");
  }
}

// ---- Helpers for the older phone endpoints (src/routes/api/public/mobile/pin-sign-in, call-brief)
// and the web app's before-call guide. The phone holds only its user's own session; every read
// runs under that session's access rules.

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
  review?: { note: string; result: "connected" | "no_answer" | "phone_off" | "callback" },
): Promise<CallBriefResult> {
  if (review) {
    const { data, error } = await supabase.rpc("my_sign_in_state");
    if (error || signInState(data) !== "ok") return { ok: false, reason: "not_found" };
  }
  const [lead, contacts] = await Promise.all([
    supabase
      .from("leads")
      .select("full_name, phone_e164, email, stage, source, notes, next_action, do_not_contact")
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
  if (!lead.data || (review && (lead.data.do_not_contact || ["won", "lost"].includes(lead.data.stage)))) return { ok: false, reason: "not_found" };
  const facts = briefFacts(lead.data, contacts.data, {
    name: lead.data.full_name,
    phone: lead.data.phone_e164,
    email: lead.data.email,
  });
  const { draftCallBrief } = await import("@/lib/lead-brief.server");
  if (!review) return draftCallBrief(facts, language);
  const identity = { name: lead.data.full_name, phone: lead.data.phone_e164, email: lead.data.email };
  const interview = briefFacts({ stage: lead.data.stage, source: "", next_action: "", notes: review.note }, [], identity);
  return draftCallBrief(`${facts}\n\nCurrent unsaved agent self-report (not independently verified), reported outcome: ${review.result}\n${interview}`, language, true);
}
