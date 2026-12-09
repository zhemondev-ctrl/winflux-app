import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { PHONE_VECTORS } from "./phone-vectors";

// Runs the real database rules as real signed-in fixture accounts (see db/seed.sql).
// It only ever runs against a draft's own local database: any other address skips the whole file.
const url = process.env["SUPABASE_URL"] ?? "";
const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
const local =
  /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url) && key !== "" && serviceKey !== "";

const PASSWORD = "draft-fixture-Pass1!";
const ORG_A = "e0000000-0000-4000-8000-00000000000b";
const ORG_B = "e0000000-0000-4000-8000-00000000000c";
const ID = {
  agentA1: "b0000000-0000-4000-8000-000000000002",
  agentA2: "b0000000-0000-4000-8000-000000000003",
  inactiveA: "b0000000-0000-4000-8000-000000000004",
  agentB: "c0000000-0000-4000-8000-000000000002",
};

type Client = SupabaseClient<Database>;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

async function signIn(email: string): Promise<Client> {
  const client = createClient<Database>(url, key, options);
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`Fixture ${email} could not sign in: ${error.message}`);
  return client;
}

let phoneCounter = Math.floor(Math.random() * 9_000_000);
const freshPhone = () =>
  `017${String(10_000_000 + (phoneCounter++ % 89_999_999)).padStart(8, "0")}`;

async function create(client: Client, phone: string, name = "Fixture lead") {
  return client.rpc("lead_create", { p_full_name: name, p_phone: phone });
}
async function mustCreate(client: Client, phone = freshPhone()): Promise<string> {
  const { data, error } = await create(client, phone);
  if (error || !data) throw new Error(`lead_create failed: ${error?.message}`);
  return data;
}
async function visibleIds(client: Client): Promise<string[]> {
  const { data, error } = await client.from("leads").select("id");
  if (error) throw error;
  return data.map((row) => row.id);
}
async function events(client: Client, leadId: string) {
  const { data, error } = await client
    .from("lead_events")
    .select("kind, from_value, to_value, actor_id")
    .eq("lead_id", leadId)
    .order("id");
  if (error) throw error;
  return data;
}
const assign = (client: Client, leadId: string, assignee: string | null) =>
  client.rpc("lead_assign", { p_lead_id: leadId, p_assignee: assignee as string });

describe.skipIf(!local)("LeadHub database rules", () => {
  let managerA: Client, agentA1: Client, agentA2: Client, inactiveA: Client;
  let managerB: Client, agentB: Client, outsider: Client, admin: Client;

  const cleanUp = async () => {
    const { error } = await admin.from("leads").delete().in("org_id", [ORG_A, ORG_B]);
    if (error) throw error;
  };

  beforeAll(async () => {
    admin = createClient<Database>(url, serviceKey, options);
    const fixture = (name: string) => signIn(`${name}@example.com`);
    managerA = await fixture("test.manager.a");
    agentA1 = await fixture("test.agent.a1");
    agentA2 = await fixture("test.agent.a2");
    inactiveA = await fixture("test.inactive.a");
    managerB = await fixture("test.manager.b");
    agentB = await fixture("test.agent.b");
    outsider = await fixture("test.outsider");
    await cleanUp();
  });
  afterAll(async () => {
    await cleanUp();
  });

  it("stores phone numbers exactly as the page-side rule does", async () => {
    for (const [entered, stored] of PHONE_VECTORS) {
      const { data, error } = await managerA.rpc("normalize_phone", { p: entered });
      expect(error, entered).toBeNull();
      expect(data ?? null, entered).toBe(stored);
    }
  });

  it("refuses the same number twice in one organization, however it is typed", async () => {
    const local11 = freshPhone();
    const id = await mustCreate(managerA, local11);
    const { data: row } = await managerA.from("leads").select("phone_e164").eq("id", id).single();
    expect(row?.phone_e164).toBe(`+880${local11.slice(1)}`);

    for (const client of [managerA, agentA1]) {
      for (const typed of [
        local11,
        `+880 ${local11.slice(1, 5)}-${local11.slice(5)}`,
        `00880${local11.slice(1)}`,
      ]) {
        const { error } = await create(client, typed);
        expect(error?.message, typed).toContain("duplicate_lead");
      }
    }
    expect(
      (
        await managerA
          .from("leads")
          .select("id")
          .eq("phone_e164", `+880${local11.slice(1)}`)
      ).data,
    ).toHaveLength(1);
  });

  it("allows the same number in a different organization without revealing the other lead", async () => {
    const phone = freshPhone();
    const idA = await mustCreate(managerA, phone);
    const idB = await mustCreate(managerB, phone);
    expect(idB).not.toBe(idA);
    expect(await visibleIds(managerB)).not.toContain(idA);
    expect(await visibleIds(managerA)).not.toContain(idB);
  });

  it("refuses invalid phone numbers", async () => {
    const { error } = await create(managerA, "12345");
    expect(error?.message).toContain("invalid_phone");
  });

  it("shows managers every lead in their organization and agents only their own", async () => {
    const id = await mustCreate(managerA);
    expect(await visibleIds(managerA)).toContain(id);
    for (const client of [agentA1, agentA2, inactiveA, managerB, agentB, outsider]) {
      expect(await visibleIds(client)).not.toContain(id);
      expect((await client.from("lead_events").select("id").eq("lead_id", id)).data).toEqual([]);
    }
    expect((await assign(managerA, id, ID.agentA1)).error).toBeNull();
    expect(await visibleIds(agentA1)).toContain(id);
    for (const client of [agentA2, inactiveA, managerB, agentB, outsider]) {
      expect(await visibleIds(client)).not.toContain(id);
    }
  });

  it("assigns an agent's own new lead to that agent", async () => {
    const id = await mustCreate(agentA1);
    const { data } = await agentA1
      .from("leads")
      .select("assigned_to, created_by")
      .eq("id", id)
      .single();
    expect(data).toEqual({ assigned_to: ID.agentA1, created_by: ID.agentA1 });
    expect(await visibleIds(agentA2)).not.toContain(id);
    expect((await events(agentA1, id)).map((event) => event.kind)).toEqual(["created", "assigned"]);
  });

  it("lets only a manager assign, and only to active members of the same organization", async () => {
    const id = await mustCreate(agentA1);
    expect((await assign(agentA1, id, ID.agentA2)).error?.message).toContain("manager_only");
    expect((await assign(managerA, id, ID.agentB)).error?.message).toContain("invalid_assignee");
    expect((await assign(managerA, id, ID.inactiveA)).error?.message).toContain("invalid_assignee");
    expect((await assign(managerB, id, ID.agentB)).error?.message).toContain("lead_not_found");
    expect((await assign(outsider, id, ID.agentA1)).error?.message).toContain("not_a_member");
    const { data } = await managerA.from("leads").select("assigned_to").eq("id", id).single();
    expect(data?.assigned_to).toBe(ID.agentA1);
  });

  it("keeps an append-only assignment history", async () => {
    const id = await mustCreate(managerA);
    await assign(managerA, id, ID.agentA1);
    await assign(managerA, id, ID.agentA1); // no change, no entry
    await assign(managerA, id, ID.agentA2);
    await assign(managerA, id, null);
    const history = (await events(managerA, id)).filter((event) => event.kind === "assigned");
    expect(history.map((event) => [event.from_value, event.to_value])).toEqual([
      [null, ID.agentA1],
      [ID.agentA1, ID.agentA2],
      [ID.agentA2, null],
    ]);

    const before = await events(managerA, id);
    const insert = await managerA
      .from("lead_events")
      .insert({ org_id: ORG_A, lead_id: id, actor_id: ID.agentA1, kind: "assigned" });
    const update = await managerA
      .from("lead_events")
      .update({ to_value: "tampered" })
      .eq("lead_id", id);
    const remove = await managerA.from("lead_events").delete().eq("lead_id", id);
    const adminUpdate = await admin
      .from("lead_events")
      .update({ to_value: "tampered" })
      .eq("lead_id", id);
    for (const result of [insert, update, remove, adminUpdate])
      expect(result.error?.code).toBe("42501");
    expect(await events(managerA, id)).toEqual(before);
  });

  it("refuses direct changes to leads from the browser", async () => {
    const id = await mustCreate(managerA);
    const insert = await managerA.from("leads").insert({
      org_id: ORG_A,
      full_name: "x",
      phone_e164: "+8801700000999",
      phone_entered: "x",
      created_by: ID.agentA1,
    });
    const update = await managerA.from("leads").update({ org_id: ORG_B }).eq("id", id);
    const remove = await managerA.from("leads").delete().eq("id", id);
    for (const result of [insert, update, remove]) expect(result.error?.code).toBe("42501");
    expect(await visibleIds(managerA)).toContain(id);
  });

  it("lets an agent edit only their own leads, still without duplicates", async () => {
    const other = freshPhone();
    await mustCreate(managerA, other);
    const id = await mustCreate(agentA1);
    const edit = (client: Client, phone: string) =>
      client.rpc("lead_update", { p_lead_id: id, p_full_name: "Renamed lead", p_phone: phone });
    const own = freshPhone();
    expect((await edit(agentA2, own)).error?.message).toContain("lead_not_found");
    expect((await edit(agentB, own)).error?.message).toContain("lead_not_found");
    expect((await edit(agentA1, other)).error?.message).toContain("duplicate_lead");
    expect((await edit(agentA1, own)).error).toBeNull();
    const { data } = await agentA1
      .from("leads")
      .select("full_name, phone_e164")
      .eq("id", id)
      .single();
    expect(data).toEqual({ full_name: "Renamed lead", phone_e164: `+880${own.slice(1)}` });
    expect((await events(agentA1, id)).at(-1)).toMatchObject({
      kind: "updated",
      to_value: "name,phone",
    });
  });

  it("records follow-ups and stage changes, and clears the follow-up when a lead closes", async () => {
    const id = await mustCreate(agentA1);
    const at = new Date(Date.now() + 86_400_000).toISOString();
    const followUp = (client: Client, when: string | null) =>
      client.rpc("lead_set_follow_up", { p_lead_id: id, p_at: when as string });
    const stage = (client: Client, to: Database["public"]["Enums"]["lead_stage"]) =>
      client.rpc("lead_set_stage", { p_lead_id: id, p_stage: to });

    expect((await followUp(agentA2, at)).error?.message).toContain("lead_not_found");
    expect((await followUp(agentA1, at)).error).toBeNull();
    const read = async () =>
      (await agentA1.from("leads").select("stage, next_follow_up_at").eq("id", id).single()).data;
    expect(new Date((await read())?.next_follow_up_at ?? 0).toISOString()).toBe(at);

    expect((await stage(agentA1, "contacted")).error).toBeNull();
    expect((await stage(agentA1, "won")).error).toBeNull();
    expect(await read()).toEqual({ stage: "won", next_follow_up_at: null });
    expect((await followUp(agentA1, at)).error?.message).toContain("lead_closed");
    expect((await stage(agentA1, "contacted")).error?.message).toContain("reopen_manager_only");
    expect((await stage(managerA, "contacted")).error).toBeNull();
    expect((await read())?.stage).toBe("contacted");

    expect(
      (await events(agentA1, id)).map((event) => [
        event.kind,
        event.from_value === null,
        event.to_value === null,
      ]),
    ).toEqual([
      ["created", true, false],
      ["assigned", true, false],
      ["follow_up_set", true, false],
      ["stage_changed", false, false],
      ["stage_changed", false, false],
      ["follow_up_set", false, true],
      ["stage_changed", false, false],
    ]);
  });

  it("fails closed for people with no active membership", async () => {
    for (const client of [outsider, inactiveA]) {
      expect((await create(client, freshPhone())).error?.message).toContain("not_a_member");
      expect(await visibleIds(client)).toEqual([]);
      expect((await client.from("org_members").select("user_id")).data).toEqual([]);
      expect((await client.from("organizations").select("id")).data).toEqual([]);
      const { data } = await client.rpc("lead_summary");
      expect(data).toMatchObject({ total: 0, open: 0, unassigned: 0, mine: 0 });
    }
  });

  it("keeps members and counts inside each organization", async () => {
    await mustCreate(managerA);
    const { data: members } = await managerB.from("org_members").select("org_id");
    expect(new Set(members?.map((member) => member.org_id))).toEqual(new Set([ORG_B]));
    for (const client of [managerA, managerB, agentA1, agentB]) {
      const { data } = await client.rpc("lead_summary");
      expect(data).toMatchObject({ total: (await visibleIds(client)).length });
    }
  });

  it("is unreachable without signing in", async () => {
    const anonymous = createClient<Database>(url, key, options);
    expect((await anonymous.from("leads").select("id")).data ?? []).toEqual([]);
    expect((await create(anonymous, freshPhone())).error).not.toBeNull();
  });

  it("leaves the existing call log and team rules as they were", async () => {
    const teamAgent = await signIn("agent.rima@example.com");
    expect((await teamAgent.rpc("is_staff")).data).toBe(true);
    expect((await teamAgent.from("calls").select("id")).data?.length).toBeGreaterThan(0);
    expect((await outsider.rpc("is_staff")).data).toBe(false);
    expect((await outsider.from("calls").select("id")).data).toEqual([]);
    expect((await outsider.from("staff_emails").select("email")).data).toEqual([]);
  });
});
