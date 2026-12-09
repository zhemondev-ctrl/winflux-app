// Team member rules shared by the Command Center and its server functions. The database functions
// `org_member_add` and `org_member_set_active` decide who may change the team.
export const MEMBER_NAME_MAX = 120;
export const MEMBER_ROLES = ["agent", "manager"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  agent: "Agent",
  manager: "Operator",
};

export function isMemberRole(value: string): value is MemberRole {
  return (MEMBER_ROLES as readonly string[]).includes(value);
}
export function memberNameProblem(name: string): string | null {
  const clean = name.trim();
  if (clean === "") return "Enter the person's name.";
  return clean.length > MEMBER_NAME_MAX ? "The name is too long (120 characters at most)." : null;
}

export const TEAM_ERROR_CODES = [
  "not_a_member",
  "manager_only",
  "invalid_name",
  "invalid_role",
  "invalid_member",
  "already_member",
  "cannot_change_self",
] as const;
export type TeamErrorCode = (typeof TEAM_ERROR_CODES)[number] | "failed";
export const TEAM_ERROR_MESSAGES: Record<TeamErrorCode, string> = {
  not_a_member: "You don't have access to a workspace.",
  manager_only: "Only a manager can change the team.",
  invalid_name: "Enter the person's name (120 characters at most).",
  invalid_role: "Choose Agent or Manager.",
  invalid_member: "That person isn't a member of your workspace.",
  already_member: "That person is already in a workspace.",
  cannot_change_self: "You can't deactivate yourself.",
  failed: "That didn't work. Please try again.",
};
export function teamErrorCode(message: string | undefined): TeamErrorCode {
  return TEAM_ERROR_CODES.find((code) => message?.includes(code)) ?? "failed";
}
