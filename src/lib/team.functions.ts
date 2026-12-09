import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isMemberRole,
  MEMBER_NAME_MAX,
  memberNameProblem,
  teamErrorCode,
  type TeamErrorCode,
} from "@/lib/team";

type Done<T = object> = ({ ok: true } & T) | { ok: false; code: TeamErrorCode };

// A manager adds a person who will sign in with an employee ID and PIN. The role is checked as
// the caller before an account is made, and again by the database when the membership is saved.
export const addTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        name: z
          .string()
          .max(MEMBER_NAME_MAX + 20)
          .refine((value) => memberNameProblem(value) === null, "invalid_name"),
        role: z.string().refine(isMemberRole, "invalid_role"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<Done<{ userId: string }>> => {
    if (!isMemberRole(data.role)) return { ok: false, code: "invalid_role" };
    const role = await context.supabase.rpc("my_org_role");
    if (role.error) return { ok: false, code: "failed" };
    if (role.data === null) return { ok: false, code: "not_a_member" };
    if (role.data !== "manager") return { ok: false, code: "manager_only" };

    const name = data.name.trim();
    const { createMemberAccount, deleteMemberAccount } = await import("@/lib/team.server");
    const userId = await createMemberAccount(name);
    if (!userId) return { ok: false, code: "failed" };
    const { error } = await context.supabase.rpc("org_member_add", {
      p_user_id: userId,
      p_display_name: name,
      p_role: data.role,
    });
    if (error) {
      await deleteMemberAccount(userId);
      const code = teamErrorCode(error.message);
      if (code === "failed") console.error(`[team] add failed: ${error.message}`);
      return { ok: false, code };
    }
    return { ok: true, userId };
  });

// A manager switches a member off (no sign-in, no access) or on again.
export const setMemberActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.uuid(), active: z.boolean() }).parse(input))
  .handler(async ({ data, context }): Promise<Done> => {
    const { error } = await context.supabase.rpc("org_member_set_active", {
      p_user_id: data.userId,
      p_active: data.active,
    });
    if (!error) return { ok: true };
    const code = teamErrorCode(error.message);
    if (code === "failed") console.error(`[team] set active failed: ${error.message}`);
    return { ok: false, code };
  });
