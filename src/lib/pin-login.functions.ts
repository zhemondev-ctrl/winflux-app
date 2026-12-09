import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  loginIdProblem,
  normalizeLoginId,
  PIN_LOGIN_ENABLED,
  pinErrorCode,
  pinProblem,
  type PinCode,
} from "@/lib/pin-login";
import type { PinSignIn } from "@/lib/pin-login.server";

type Done = { ok: true } | { ok: false; code: PinCode };
type LooseRpc = (
  fn: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const loginId = z
  .string()
  .max(40)
  .refine((value) => loginIdProblem(value) === null, "invalid_login_id");
const anyPin = z.string().regex(/^[0-9]{6}$/);
const newPin = z.string().refine((value) => pinProblem(value) === null, "weak_pin");

// Open to signed-out visitors by nature. The database counts wrong tries per ID and locks it.
export const pinSignIn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ loginId, pin: anyPin }).parse(input))
  .handler(async ({ data }): Promise<PinSignIn> => {
    if (!PIN_LOGIN_ENABLED) return { ok: false, code: "not_enabled" };
    const { signInWithPin } = await import("@/lib/pin-login.server");
    return signInWithPin(normalizeLoginId(data.loginId), data.pin);
  });

// A manager gives a member an ID and starting PIN, or resets them. The database checks the role.
export const provisionAgentLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.uuid(), loginId, pin: newPin }).parse(input))
  .handler(async ({ data, context }): Promise<Done> => {
    if (!PIN_LOGIN_ENABLED) return { ok: false, code: "not_enabled" };
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as LooseRpc;
    const { error } = await rpc("agent_login_provision", {
      p_user_id: data.userId,
      p_login_id: normalizeLoginId(data.loginId),
      p_pin: data.pin,
    });
    return error ? { ok: false, code: pinErrorCode(error.message) } : { ok: true };
  });

// The signed-in person changes their own PIN; a wrong current PIN counts toward the lockout.
export const changeMyPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ current: anyPin, next: newPin }).parse(input))
  .handler(async ({ data, context }): Promise<Done> => {
    if (!PIN_LOGIN_ENABLED) return { ok: false, code: "not_enabled" };
    const rpc = context.supabase.rpc.bind(context.supabase) as unknown as LooseRpc;
    const { data: verdict, error } = await rpc("agent_login_change_pin", {
      p_current: data.current,
      p_new: data.next,
    });
    if (error) return { ok: false, code: pinErrorCode(error.message) };
    if (verdict === "ok") return { ok: true };
    return { ok: false, code: verdict === "locked" ? "locked" : "invalid" };
  });
