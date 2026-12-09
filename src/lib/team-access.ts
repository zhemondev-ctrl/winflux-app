import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Whether the signed-in person is on the team and whether they are a manager. The database enforces both.
export const teamAccessQuery = (userId: string) =>
  queryOptions({
    queryKey: ["team-access", userId],
    queryFn: async () => {
      const [staff, manager, user] = await Promise.all([
        supabase.rpc("is_staff"),
        supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
        supabase.auth.getUser(),
      ]);
      if (staff.error) throw staff.error;
      if (manager.error) throw manager.error;
      return {
        onTeam: staff.data === true,
        manager: manager.data === true,
        email: user.data.user?.email ?? "",
      };
    },
  });

// Whether the signed-in person may use the call log, and whether they manage their workspace.
// Decided by the database from their active workspace membership; the page only reads the answer.
export const callAccessQuery = (userId: string) =>
  queryOptions({
    queryKey: ["call-access", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("call_access");
      if (error) throw error;
      return { member: data === "member" || data === "manager", manager: data === "manager" };
    },
  });
