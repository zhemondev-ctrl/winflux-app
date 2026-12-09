import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";

// Who may reach calls, call recordings and call signals, checked as real signed-in fixture accounts
// from two separate workspaces (see db/seed.sql). It only ever runs against a draft's own local
// database: any other address skips the whole file.
const url = process.env["SUPABASE_URL"] ?? "";
const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
const local =
  /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url) && key !== "" && serviceKey !== "";

const PASSWORD = "draft-fixture-Pass1!";
const BUCKET = "call-recordings";
const ORG_A = "e0000000-0000-4000-8000-00000000000b";
const ORG_B = "e0000000-0000-4000-8000-00000000000c";
const ID = {
  managerA: "b0000000-0000-4000-8000-000000000001",
  agentA1: "b0000000-0000-4000-8000-000000000002",
  agentA2: "b0000000-0000-4000-8000-000000000003",
  inactiveA: "b0000000-0000-4000-8000-000000000004",
  tempPinA: "b0000000-0000-4000-8000-000000000005",
  agentB: "c0000000-0000-4000-8000-000000000002",
  outsider: "d0000000-0000-4000-8000-000000000001",
};
const CALL = {
  managerA: "90000000-0000-4000-8000-000000000001",
  agentA1: "90000000-0000-4000-8000-000000000002",
  agentA2: "90000000-0000-4000-8000-000000000003",
  inactiveA: "90000000-0000-4000-8000-000000000004",
  tempPinA: "90000000-0000-4000-8000-000000000005",
  agentB: "90000000-0000-4000-8000-000000000006",
};
const FIXTURE_CALLS = Object.values(CALL);
const TEST_NOTE = "call-access test row";

type Client = SupabaseClient<Database>;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

async function signIn(email: string): Promise<Client> {
  const client = createClient<Database>(url, key, options);
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`Fixture ${email} could not sign in: ${error.message}`);
  return client;
}
// The fixture calls this person can read.
async function seen(client: Client): Promise<string[]> {
  const { data, error } = await client.from("calls").select("id").in("id", FIXTURE_CALLS);
  if (error) return [];
  return data.map((row) => row.id).sort();
}
const addCall = (client: Client, userId: string, extra: Record<string, string> = {}) =>
  client
    .from("calls")
    .insert({
      user_id: userId,
      phone_number: "+880 1700-999999",
      direction: "outgoing",
      notes: TEST_NOTE,
      ...extra,
    })
    .select("id, org_id, user_id, staff_name")
    .maybeSingle();
const signalOwners = async (client: Client) =>
  ((await client.from("call_signals").select("user_id")).data ?? []).map((row) => row.user_id);
const upload = (client: Client, path: string) =>
  client.storage
    .from(BUCKET)
    .upload(path, new Blob(["fixture"], { type: "audio/mpeg" }), { upsert: false });
const canOpen = async (client: Client, path: string) =>
  (await client.storage.from(BUCKET).download(path)).data !== null;

describe.skipIf(!local)("Call, recording and call-signal access by workspace", () => {
  let admin: Client, anonymous: Client;
  let managerA: Client, agentA1: Client, agentA2: Client, inactiveA: Client;
  let managerB: Client, agentB: Client, outsider: Client, legacyAdmin: Client;
  const recording = `${ID.agentA1}/call-access-test-${Date.now()}.mp3`;
  const extraUsers: string[] = [];

  const cleanUp = async () => {
    await admin.from("calls").delete().eq("notes", TEST_NOTE);
    await admin.from("call_signals").delete().in("org_id", [ORG_A, ORG_B]);
    await admin.from("agent_logins").delete().eq("user_id", ID.tempPinA);
    await admin.from("staff_emails").delete().eq("email", "test.inactive.a@example.com");
    await admin.storage.from(BUCKET).remove([recording]);
    await admin.auth.admin.updateUserById(ID.tempPinA, { ban_duration: "none" });
    for (const id of extraUsers.splice(0)) {
      await admin.from("org_members").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
    }
  };

  beforeAll(async () => {
    admin = createClient<Database>(url, serviceKey, options);
    anonymous = createClient<Database>(url, key, options);
    await cleanUp();
    const fixture = (name: string) => signIn(`${name}@example.com`);
    managerA = await fixture("test.manager.a");
    agentA1 = await fixture("test.agent.a1");
    agentA2 = await fixture("test.agent.a2");
    inactiveA = await fixture("test.inactive.a");
    managerB = await fixture("test.manager.b");
    agentB = await fixture("test.agent.b");
    outsider = await fixture("test.outsider");
    legacyAdmin = await fixture("manager"); // holds the old global "admin" role; manages the demo workspace only
  }, 60_000);
  afterAll(cleanUp);

  it("lets an agent read only their own calls", async () => {
    expect(await seen(agentA1)).toEqual([CALL.agentA1]);
    expect(await seen(agentA2)).toEqual([CALL.agentA2]);
    expect(await seen(agentB)).toEqual([CALL.agentB]);
    expect((await agentA1.rpc("call_access")).data).toBe("member");
  });

  it("lets a manager read their own workspace's calls and nothing from another", async () => {
    expect(await seen(managerA)).toEqual(
      [CALL.managerA, CALL.agentA1, CALL.agentA2, CALL.inactiveA, CALL.tempPinA].sort(),
    );
    expect(await seen(managerB)).toEqual([CALL.agentB]);
    expect((await managerA.rpc("call_access")).data).toBe("manager");
  });

  it("gives the old global admin role and the team email list no access by themselves", async () => {
    expect(await seen(legacyAdmin)).toEqual([]);
    await admin
      .from("staff_emails")
      .insert({ email: "test.inactive.a@example.com", added_by: ID.managerA });
    expect((await inactiveA.rpc("is_staff")).data).toBe(true);
    expect((await inactiveA.rpc("call_access")).data).toBe("none");
    expect(await seen(inactiveA)).toEqual([]);
    expect((await outsider.rpc("call_access")).data).toBe("none");
    expect(await seen(outsider)).toEqual([]);
    expect((await addCall(outsider, ID.outsider)).error).not.toBeNull();
    expect((await outsider.rpc("call_signal_report", { p_state: "on_call" })).error).not.toBeNull();
    expect((await upload(outsider, `${ID.outsider}/x.mp3`)).error).not.toBeNull();
  });

  it("sets the workspace and author on a new call from the signed-in member, not from the request", async () => {
    const spoofed = await addCall(agentA1, ID.agentA1, {
      org_id: ORG_B,
      staff_name: "Someone Else",
    });
    expect(spoofed.error).toBeNull();
    expect(spoofed.data).toMatchObject({
      org_id: ORG_A,
      user_id: ID.agentA1,
      staff_name: "Test Agent A1",
    });
    expect((await addCall(agentA1, ID.agentA2)).error).not.toBeNull();

    const id = spoofed.data?.id ?? "";
    await agentA1.from("calls").update({ org_id: ORG_B, notes: TEST_NOTE }).eq("id", id);
    expect((await admin.from("calls").select("org_id").eq("id", id).single()).data?.org_id).toBe(
      ORG_A,
    );
    expect((await managerB.from("calls").select("id").eq("id", id)).data).toEqual([]);
  });

  it("stops edits and deletes across people and workspaces", async () => {
    await agentA2.from("calls").update({ notes: "changed" }).eq("id", CALL.agentA1);
    await managerB.from("calls").update({ notes: "changed" }).eq("id", CALL.agentA1);
    await managerA.from("calls").update({ notes: "changed" }).eq("id", CALL.agentA1);
    await agentA2.from("calls").delete().eq("id", CALL.agentA1);
    await managerB.from("calls").delete().eq("id", CALL.agentA1);
    await agentB.from("calls").delete().eq("id", CALL.agentA1);
    const { data } = await admin.from("calls").select("notes").eq("id", CALL.agentA1).single();
    expect(data?.notes).toBe("Fixture call by agent A1.");

    const own = await addCall(agentA2, ID.agentA2);
    expect(
      (
        await managerA
          .from("calls")
          .delete()
          .eq("id", own.data?.id ?? "")
          .select("id")
      ).data,
    ).toHaveLength(1);
  });

  it("refuses a member who has been switched off, even for their own earlier call", async () => {
    expect((await inactiveA.rpc("call_access")).data).toBe("none");
    expect(await seen(inactiveA)).toEqual([]);
    expect((await addCall(inactiveA, ID.inactiveA)).error).not.toBeNull();
    expect(
      (await inactiveA.rpc("call_signal_report", { p_state: "on_call" })).error,
    ).not.toBeNull();
    expect((await upload(inactiveA, `${ID.inactiveA}/x.mp3`)).error).not.toBeNull();
  });

  it("is closed to anyone who is not signed in, including the functions called directly", async () => {
    expect(await seen(anonymous)).toEqual([]);
    expect((await addCall(anonymous, ID.agentA1)).error).not.toBeNull();
    expect((await anonymous.from("call_signals").select("user_id")).data ?? []).toEqual([]);
    for (const fn of ["call_access", "my_call_org", "my_call_managed_org"] as const) {
      expect((await anonymous.rpc(fn)).error, fn).not.toBeNull();
    }
    expect(
      (await anonymous.rpc("call_signal_report", { p_state: "on_call" })).error,
    ).not.toBeNull();
    expect((await upload(anonymous, `${ID.agentA1}/x.mp3`)).error).not.toBeNull();
  });

  it("answers the direct functions only about the caller, with the role read from membership", async () => {
    expect((await agentA1.rpc("my_call_org")).data).toBe(ORG_A);
    expect((await agentA1.rpc("my_call_managed_org")).data).toBeNull();
    expect((await managerA.rpc("my_call_managed_org")).data).toBe(ORG_A);
    expect((await managerB.rpc("my_call_managed_org")).data).toBe(ORG_B);
    expect((await agentA1.rpc("_call_identity_proven" as never)).error).not.toBeNull();
  });

  it("shows a call signal to its owner and their workspace's manager only", async () => {
    expect((await agentA1.rpc("call_signal_report", { p_state: "on_call" })).error).toBeNull();
    expect((await agentB.rpc("call_signal_report", { p_state: "on_call" })).error).toBeNull();
    expect((await agentA1.rpc("call_signal_report", { p_state: "driving" })).error).not.toBeNull();
    expect(await signalOwners(agentA1)).toEqual([ID.agentA1]);
    expect(await signalOwners(agentA2)).toEqual([]);
    expect(await signalOwners(managerA)).toEqual([ID.agentA1]);
    expect(await signalOwners(managerB)).toEqual([ID.agentB]);
    expect(await signalOwners(legacyAdmin)).toEqual([]);
    const direct = await agentA2
      .from("call_signals")
      .insert({ user_id: ID.agentA2, org_id: ORG_A, state: "on_call" });
    expect(direct.error).not.toBeNull();
  });

  it("keeps a recording to its author and their workspace's manager", async () => {
    expect((await upload(agentA2, recording)).error).not.toBeNull(); // someone else's folder
    expect((await upload(agentA1, recording)).error).toBeNull();
    expect(await canOpen(agentA1, recording)).toBe(true);
    expect(await canOpen(managerA, recording)).toBe(true);
    for (const other of [agentA2, managerB, agentB, outsider, inactiveA, legacyAdmin, anonymous]) {
      expect(await canOpen(other, recording)).toBe(false);
    }
    expect((await agentA1.storage.from(BUCKET).createSignedUrl(recording, 60)).error).toBeNull();
    expect(
      (await managerB.storage.from(BUCKET).createSignedUrl(recording, 60)).error,
    ).not.toBeNull();
    await agentA2.storage.from(BUCKET).remove([recording]);
    await managerB.storage.from(BUCKET).remove([recording]);
    expect(await canOpen(agentA1, recording)).toBe(true);
    await managerA.storage.from(BUCKET).remove([recording]);
    expect(await canOpen(agentA1, recording)).toBe(false);
  });

  it("holds back a session that predates a PIN reset and one still on a starting PIN", async () => {
    const before = await signIn("test.temppin.a@example.com");
    expect(await seen(before)).toEqual([CALL.tempPinA]);
    expect((await upload(before, recording)).error).not.toBeNull(); // not their folder
    const own = `${ID.tempPinA}/call-access-test.mp3`;
    expect((await upload(before, own)).error).toBeNull();

    const reset = await managerA.rpc("agent_login_provision", {
      p_user_id: ID.tempPinA,
      p_login_id: "temppina",
      p_pin: "482915",
    });
    expect(reset.error).toBeNull();

    const starting = await signIn("test.temppin.a@example.com");
    for (const session of [before, starting]) {
      expect((await session.rpc("call_access")).data).toBe("none");
      expect(await seen(session)).toEqual([]);
      expect((await addCall(session, ID.tempPinA)).error).not.toBeNull();
      expect(
        (await session.rpc("call_signal_report", { p_state: "on_call" })).error,
      ).not.toBeNull();
      expect((await session.rpc("my_call_org")).data).toBeNull();
      expect(await canOpen(session, own)).toBe(false);
      expect((await upload(session, `${ID.tempPinA}/held-back.mp3`)).error).not.toBeNull();
    }

    const changed = await starting.rpc("agent_login_change_pin", {
      p_current: "482915",
      p_new: "739164",
    });
    expect(changed.data).toBe("ok");
    expect(await seen(starting)).toEqual([CALL.tempPinA]);
    expect(await canOpen(starting, own)).toBe(true);
    expect(await seen(before)).toEqual([]); // the earlier session stays ended
    await admin.storage.from(BUCKET).remove([own]);
  });

  it("refuses a banned account that still holds a valid session", async () => {
    const session = await signIn("test.temppin.a@example.com");
    expect(await seen(session)).toEqual([CALL.tempPinA]);
    await admin.auth.admin.updateUserById(ID.tempPinA, { ban_duration: "1h" });
    try {
      expect((await session.rpc("call_access")).data).toBe("none");
      expect(await seen(session)).toEqual([]);
      expect((await addCall(session, ID.tempPinA)).error).not.toBeNull();
    } finally {
      await admin.auth.admin.updateUserById(ID.tempPinA, { ban_duration: "none" });
    }
    expect(await seen(session)).toEqual([CALL.tempPinA]);
  });

  it("refuses a member whose email was never verified by a sign-in provider", async () => {
    const email = `test.unverified.${Date.now()}@example.com`;
    const made = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    const id = made.data.user?.id ?? "";
    expect(id).not.toBe("");
    extraUsers.push(id);
    const added = await managerA.rpc("org_member_add", {
      p_user_id: id,
      p_display_name: "Test Unverified A",
    });
    expect(added.error).toBeNull();
    const session = await signIn(email);
    expect(
      (await session.from("org_members").select("user_id").eq("user_id", id)).data,
    ).toHaveLength(1);
    expect((await session.rpc("call_access")).data).toBe("none");
    expect((await addCall(session, id)).error).not.toBeNull();
    expect((await session.rpc("call_signal_report", { p_state: "on_call" })).error).not.toBeNull();
  });
});
