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
