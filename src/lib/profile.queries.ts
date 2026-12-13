import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { avatarPath, ROSTER_REFRESH_MS, ROSTER_WINDOW_DAYS, type CallSignal } from "@/lib/profile";
import { USER_FILES_BUCKET } from "@/lib/user-files";

// Photos are fetched with the viewer's own sign-in and shown from the browser's memory, never
// through a signed link: a link would keep working after the viewer is removed from the team.
async function photoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(USER_FILES_BUCKET)
    .download(path, {}, { cache: "no-store" });
  return error || !data ? null : URL.createObjectURL(data);
}

// The signed-in person's own photo, or null when they have none.
export const myAvatarQuery = (userId: string) =>
  queryOptions({
    queryKey: ["avatar", userId],
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const bucket = supabase.storage.from(USER_FILES_BUCKET);
      const found = await bucket.list(`${userId}/profile`, { search: "avatar", limit: 1 });
      if (found.error) throw found.error;
      if (!found.data.some((file) => file.name === "avatar")) return null;
      return photoUrl(avatarPath(userId));
    },
  });

export const myEmailQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-email", userId],
    queryFn: async () => (await supabase.auth.getUser()).data.user?.email ?? "",
  });

// When each person last recorded work the viewer is allowed to see: a contact logged on a lead
// or a call added to the call log. Both carry the signed-in author and a server time.
export const rosterActivityQuery = () =>
  queryOptions({
    queryKey: ["roster-activity"],
    refetchInterval: ROSTER_REFRESH_MS,
    queryFn: async () => {
      const since = new Date(Date.now() - ROSTER_WINDOW_DAYS * 24 * 3_600_000).toISOString();
      const [contacts, calls] = await Promise.all([
        supabase
          .from("lead_activities")
          .select("actor_id, created_at")
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("calls")
          .select("user_id, created_at")
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(1000),
      ]);
      if (contacts.error) throw contacts.error;
      if (calls.error) throw calls.error;
      const last: Record<string, string> = {};
      const note = (userId: string, at: string) => {
        const known = last[userId];
        if (!known || new Date(at).getTime() > new Date(known).getTime()) last[userId] = at;
      };
      for (const row of contacts.data) note(row.actor_id, row.created_at);
      for (const row of calls.data) note(row.user_id, row.created_at);
      return last;
    },
  });

// Sign-in IDs without their PINs: a manager gets the whole workspace, anyone else their own.
export const agentLoginsQuery = () =>
  queryOptions({
    queryKey: ["agent-logins"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("agent_login_overview");
      if (error) throw error;
      return data;
    },
  });

// The photos of the people in the viewer's workspace, by member id; people without one are left out.
export const teamAvatarsQuery = (userIds: string[]) =>
  queryOptions({
    queryKey: ["team-avatars", userIds],
    staleTime: 30 * 60_000,
    enabled: userIds.length > 0,
    queryFn: async () => {
      // Re-check active membership even when an old caller supplies cached member IDs.
      const { data: members, error } = await supabase
        .from("org_members")
        .select("user_id")
        .eq("active", true)
        .in("user_id", userIds);
      if (error) throw error;
      const activeIds = members.map((member) => member.user_id);
      const found = await Promise.all(activeIds.map((userId) => photoUrl(avatarPath(userId))));
      const urls: Record<string, string> = {};
      found.forEach((url, index) => {
        const userId = activeIds[index];
        if (userId && url) urls[userId] = url;
      });
      return urls;
    },
  });

// Each person's latest call signal, as reported by their own signed-in device and stamped by the server.
export const callSignalsQuery = () =>
  queryOptions({
    queryKey: ["call-signals"],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("call_signals")
        .select("user_id, state, reported_at");
      if (error) throw error;
      const signals: Record<string, CallSignal> = {};
      for (const row of data) {
        if (row.state === "on_call" || row.state === "idle")
          signals[row.user_id] = { state: row.state, reportedAt: row.reported_at };
      }
      return signals;
    },
  });
