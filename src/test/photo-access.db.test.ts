import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Blob as NodeBlob } from "node:buffer";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["SUPABASE_URL"] ?? "";
const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url) && !!key && !!serviceKey;
const ownerId = "b0000000-0000-4000-8000-000000000003";
const path = `${ownerId}/profile/avatar`;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
type Client = SupabaseClient<Database>;

describe.skipIf(!local)("active teammate photo access", () => {
  let admin: Client, manager: Client, owner: Client, otherWorkspace: Client;
  let originalActive = true;
  let originalPhoto: globalThis.Blob | null = null;
  const canRead = async (client: Client) =>
    (await client.storage.from("user-files").download(path, {}, { cache: "no-store" })).data !==
    null;
  const signIn = async (email: string) => {
    const client = createClient<Database>(url, key, options);
    const { error } = await client.auth.signInWithPassword({
      email,
      password: "draft-fixture-Pass1!",
    });
    if (error) throw error;
    return client;
  };
  beforeAll(async () => {
    vi.stubGlobal("Blob", NodeBlob);
    admin = createClient<Database>(url, serviceKey, options);
    manager = await signIn("test.manager.a@example.com");
    owner = await signIn("test.agent.a2@example.com");
    otherWorkspace = await signIn("test.manager.b@example.com");
    const member = await admin.from("org_members").select("active").eq("user_id", ownerId).single();
    if (member.error) throw member.error;
    originalActive = member.data.active;
    originalPhoto = (await admin.storage.from("user-files").download(path)).data;
    await admin.from("org_members").update({ active: true }).eq("user_id", ownerId);
    const uploaded = await admin.storage
      .from("user-files")
      .upload(path, new Blob(["photo fixture"]), { upsert: true });
    if (uploaded.error) throw uploaded.error;
  });
  afterAll(async () => {
    if (!admin) return;
    await admin.from("org_members").update({ active: originalActive }).eq("user_id", ownerId);
    if (originalPhoto)
      await admin.storage.from("user-files").upload(path, originalPhoto, { upsert: true });
    else await admin.storage.from("user-files").remove([path]);
    vi.unstubAllGlobals();
  });
  it("allows active teammates but denies another workspace", async () => {
    expect(await canRead(manager)).toBe(true);
    expect(await canRead(otherWorkspace)).toBe(false);
  });
  it("revokes teammate photo access as soon as the owner is disabled", async () => {
    const changed = await manager.rpc("org_member_set_active", {
      p_user_id: ownerId,
      p_active: false,
    });
    expect(changed.error).toBeNull();
    expect(await canRead(manager)).toBe(false);
    expect(await canRead(otherWorkspace)).toBe(false);
    expect(await canRead(owner)).toBe(true); // Own-file access deliberately remains unchanged.
  });
});
