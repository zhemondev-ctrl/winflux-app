// Server-only half of ID + PIN sign-in. Not reachable while PIN_LOGIN_ENABLED is false.
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { PinCode } from "@/lib/pin-login";

// The functions of the prepared database change are not in the generated types until it is
// applied; once it is, call them through the typed client and delete this.
type LooseRpc = (
  fn: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export type PinSignIn =
  | { ok: true; accessToken: string; refreshToken: string; mustChange: boolean }
  | { ok: false; code: PinCode };

// Checks the ID and PIN in the database (which counts wrong tries and locks the ID), then opens
// a normal session for that account, so every later request runs under the usual access rules.
export async function signInWithPin(loginId: string, pin: string): Promise<PinSignIn> {
  const failed = (step: string, message?: string): PinSignIn => {
    console.error(`[pin-login] ${step} failed${message ? `: ${message}` : ""}`);
    return { ok: false, code: "failed" };
  };
  const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as LooseRpc;
  const checked = await rpc("pin_login_verify", { p_login_id: loginId, p_pin: pin });
  if (checked.error) return failed("verify", checked.error.message);
  const verdict = (checked.data ?? {}) as Record<string, unknown>;
  if (verdict["ok"] !== true)
    return { ok: false, code: verdict["code"] === "locked" ? "locked" : "invalid" };
  const userId = verdict["user_id"];
  if (typeof userId !== "string") return failed("verify", "no user id");

  const account = await supabaseAdmin.auth.admin.getUserById(userId);
  const email = account.data.user?.email;
  if (!email) return failed("account lookup", account.error?.message);
  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data.properties?.hashed_token;
  if (!tokenHash) return failed("session link", link.error?.message);

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return failed("configuration");
  const visitor = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const opened = await visitor.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  const session = opened.data.session;
  if (!session) return failed("session", opened.error?.message);
  return {
    ok: true,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    mustChange: verdict["must_change"] === true,
  };
}
