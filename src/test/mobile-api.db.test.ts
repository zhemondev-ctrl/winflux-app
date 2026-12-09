import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { handleMobileRequest } from "@/lib/mobile-api.server";

// Drives the phone app's API as real fixture agents (ID + PIN from db/seed.sql) against a draft's
// own local database. Any other address skips the whole file; it must never run on live data.
const url = process.env["SUPABASE_URL"] ?? "";
const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
const local =
  /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url) && key !== "" && serviceKey !== "";

const RIMA = "a0000000-0000-4000-8000-000000000002";
const TANVIR = "a0000000-0000-4000-8000-000000000003";
const options = { auth: { persistSession: false, autoRefreshToken: false } };

type Reply = { status: number; body: Record<string, unknown> };
async function call(
  method: "GET" | "POST",
  path: string,
  token?: string,
  payload?: unknown,
): Promise<Reply> {
  const request = new Request(`http://app.test/api/public/mobile/v1/${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(payload === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const response = await handleMobileRequest(request, path.split("?")[0] ?? "");
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}
async function pinSignIn(loginId: string, pin: string) {
  const reply = await call("POST", "session/sign-in", undefined, { loginId, pin });
  if (reply.status !== 200)
    throw new Error(`fixture ${loginId} could not sign in: ${reply.status}`);
  return { access: String(reply.body["accessToken"]), refresh: String(reply.body["refreshToken"]) };
}
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const reportBody = (over: Record<string, unknown> = {}) => ({
  reportId: crypto.randomUUID(),
  channel: "call",
  result: "no_answer",
  progressed: false,
  summary: "",
  reason: "",
  verified: false,
  stage: "contacted",
  nextAction: "call_back",
  nextDueAt: inHours(4),
  ...over,
});

describe.skipIf(!local)("Phone app API", () => {
  let manager: SupabaseClient<Database>, admin: SupabaseClient<Database>;
  let rima: string, tanvir: string, otherOrg: string;
  const made: string[] = [];

  async function leadFor(assignee: string): Promise<string> {
    const phone = `017${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;
    const created = await manager.rpc("lead_create", {
      p_full_name: "Mobile test lead",
      p_phone: phone,
    });
    if (created.error || !created.data) throw new Error(`lead_create: ${created.error?.message}`);
    made.push(created.data);
    const assigned = await manager.rpc("lead_assign", {
      p_lead_id: created.data,
      p_assignee: assignee,
    });
    if (assigned.error) throw new Error(`lead_assign: ${assigned.error.message}`);
    return created.data;
  }

  beforeAll(async () => {
    admin = createClient<Database>(url, serviceKey, options);
    manager = createClient<Database>(url, key, options);
    const signedIn = await manager.auth.signInWithPassword({
      email: "manager@example.com",
      password: "draft-fixture-Pass1!",
    });
    if (signedIn.error) throw new Error(signedIn.error.message);
    rima = (await pinSignIn("rima01", "481516")).access;
    tanvir = (await pinSignIn("tanvir01", "271828")).access;
    otherOrg = (await pinSignIn("testb1", "314159")).access;
  }, 30_000);

  afterAll(async () => {
    if (made.length > 0) await admin.from("leads").delete().in("id", made);
  });

  describe("sign-in and session", () => {
    it("refuses a wrong PIN, an unknown ID and a malformed PIN with the same answer", async () => {
      for (const attempt of [
        { loginId: "tanvir01", pin: "000001" },
        { loginId: "nobody99", pin: "481516" },
        { loginId: "rima01", pin: "12" },
      ]) {
        const reply = await call("POST", "session/sign-in", undefined, attempt);
        expect(reply).toEqual({ status: 401, body: { ok: false, code: "invalid" } });
      }
      // A correct sign-in clears the wrong try counted above.
      await pinSignIn("tanvir01", "271828");
    });

    it("refuses work data without a session or with a made-up token", async () => {
      for (const token of [undefined, "abc", "a.b.c"]) {
        for (const path of ["today", "leads", "me", "reports", "intelligence"]) {
          const reply = await call("GET", path, token);
          expect(reply.status, `${path} ${token}`).toBe(401);
          expect(reply.body).toEqual({ ok: false, code: "unauthorized" });
        }
      }
    });

    it("tells a signed-in agent who they are, taking the role from the database", async () => {
      const reply = await call("GET", "me", rima);
      expect(reply.status).toBe(200);
      expect(reply.body["userId"]).toBe(RIMA);
      expect(reply.body["signInState"]).toBe("ok");
      expect(reply.body["membership"]).toMatchObject({ role: "agent" });
    });

    it("holds back a session that still has its starting PIN", async () => {
      const opened = await call("POST", "session/sign-in", undefined, {
        loginId: "testnew",
        pin: "602214",
      });
      expect(opened.body["mustChange"]).toBe(true);
      const token = String(opened.body["accessToken"]);
      expect((await call("GET", "me", token)).body["signInState"]).toBe("pin_change_required");
      for (const path of ["today", "leads", "reports"]) {
        const reply = await call("GET", path, token);
        expect(reply).toEqual({ status: 403, body: { ok: false, code: "pin_change_required" } });
      }
    });

    it("renews a session and ends it on sign-out", async () => {
      const session = await pinSignIn("rima01", "481516");
      const renewed = await call("POST", "session/refresh", undefined, {
        refreshToken: session.refresh,
      });
      expect(renewed.status).toBe(200);
      const access = String(renewed.body["accessToken"]);
      expect((await call("GET", "today", access)).status).toBe(200);
      expect((await call("POST", "session/sign-out", access)).status).toBe(200);
      const after = await call("POST", "session/refresh", undefined, {
        refreshToken: String(renewed.body["refreshToken"]),
      });
      expect(after.status).toBe(401);
    });
  });

  describe("access between agents", () => {
    it("shows a lead only to the agent it is assigned to", async () => {
      const leadId = await leadFor(RIMA);
      const mine = await call("GET", "today", rima);
      expect((mine.body["leads"] as { id: string }[]).map((lead) => lead.id)).toContain(leadId);
      expect((await call("GET", `leads/${leadId}`, rima)).status).toBe(200);

      for (const stranger of [tanvir, otherOrg]) {
        expect(await call("GET", `leads/${leadId}`, stranger)).toEqual({
          status: 404,
          body: { ok: false, code: "lead_not_found" },
        });
        const listed = await call("GET", "leads", stranger);
        expect((listed.body["leads"] as { id: string }[]).map((lead) => lead.id)).not.toContain(
          leadId,
        );
        const reported = await call("POST", `leads/${leadId}/report`, stranger, reportBody());
        expect(reported).toEqual({ status: 404, body: { ok: false, code: "lead_not_found" } });
      }
      const { count } = await admin
        .from("lead_activities")
        .select("id", { count: "exact", head: true })
        .eq("lead_id", leadId);
      expect(count).toBe(0);
    });

    it("refuses manager commands to an agent, whatever the request says", async () => {
      const leadId = await leadFor(RIMA);
      expect((await call("GET", "team", rima)).body).toEqual({ ok: false, code: "manager_only" });
      const reply = await call("POST", `leads/${leadId}/assign`, rima, {
        assigneeId: TANVIR,
        confirmed: true,
        role: "manager",
      });
      expect(reply).toEqual({ status: 403, body: { ok: false, code: "manager_only" } });
      const { data } = await admin.from("leads").select("assigned_to").eq("id", leadId).single();
      expect(data?.assigned_to).toBe(RIMA);
    });
  });

  describe("after-call report", () => {
    it("saves a repeated report once", async () => {
      const leadId = await leadFor(RIMA);
      const payload = reportBody();
      const first = await call("POST", `leads/${leadId}/report`, rima, payload);
      expect(first).toEqual({ status: 200, body: { ok: true, already: false } });
      const second = await call("POST", `leads/${leadId}/report`, rima, payload);
      expect(second).toEqual({ status: 200, body: { ok: true, already: true } });
      const { count } = await admin
        .from("lead_activities")
        .select("id", { count: "exact", head: true })
        .eq("lead_id", leadId);
      expect(count).toBe(1);
      const detail = await call("GET", `leads/${leadId}`, rima);
      expect(detail.body["lead"]).toMatchObject({
        next_action: "call_back",
        next_follow_up_at: expect.any(String),
      });
    });

    it("never saves an open lead without a next action and deadline", async () => {
      const leadId = await leadFor(RIMA);
      for (const over of [
        { nextDueAt: null },
        { nextAction: "" },
        { nextDueAt: inHours(24 * 20) },
      ]) {
        const reply = await call("POST", `leads/${leadId}/report`, rima, reportBody(over));
        expect(reply).toEqual({ status: 422, body: { ok: false, code: "next_action_required" } });
      }
      const talked = await call(
        "POST",
        `leads/${leadId}/report`,
        rima,
        reportBody({ result: "connected" }),
      );
      expect(talked.body).toEqual({ ok: false, code: "summary_required" });
    });

    it("stops all further contact once the client refuses it", async () => {
      const leadId = await leadFor(RIMA);
      const refusal = await call(
        "POST",
        `leads/${leadId}/report`,
        rima,
        reportBody({
          result: "do_not_contact",
          summary: "Asked us not to call again.",
          nextAction: "",
          nextDueAt: null,
        }),
      );
      expect(refusal.status).toBe(200);
      const detail = await call("GET", `leads/${leadId}`, rima);
      expect(detail.body["lead"]).toMatchObject({
        do_not_contact: true,
        stage: "lost",
        next_follow_up_at: null,
      });
      const again = await call("POST", `leads/${leadId}/report`, rima, reportBody());
      expect(again).toEqual({ status: 422, body: { ok: false, code: "do_not_contact" } });
    });
  });
});
