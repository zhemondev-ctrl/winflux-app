// Server-only: makes (or removes) the account behind a team member who signs in with an employee
// ID and PIN. Call only after the caller's manager role has been checked.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// These accounts have no mailbox: the address only satisfies the account system and can never
// receive a sign-in link. The person signs in with the ID and PIN a manager gives them.
export async function createMemberAccount(name: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: `member-${crypto.randomUUID()}@members.winflux.invalid`,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !data.user) {
    console.error(`[team] account creation failed: ${error?.message ?? "no user returned"}`);
    return null;
  }
  return data.user.id;
}

export async function deleteMemberAccount(userId: string): Promise<void> {
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error) console.error(`[team] cleanup of account ${userId} failed: ${error.message}`);
}
