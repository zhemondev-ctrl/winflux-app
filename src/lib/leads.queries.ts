import { periodStart, REPORT_LIMIT, type ReportFilters } from "@/lib/reports";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isUuid, leadSearchFilter, type Stage } from "@/lib/leads";

// Reads run in the browser as the signed-in person; the database decides which rows they get.

const LEAD_COLUMNS =
  "id, full_name, phone_e164, email, source, notes, stage, assigned_to, next_follow_up_at, next_action, last_activity_at, do_not_contact, lost_reason, created_at, updated_at";

// The signed-in person's workspace and role, or null when they have no active membership.
export const membershipQuery = (userId: string) =>
  queryOptions({
    queryKey: ["membership", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("org_members")
        .select("org_id, role, display_name, organizations(name)")
        .eq("user_id", userId)
        .eq("active", true)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        orgId: data.org_id,
        role: data.role,
        displayName: data.display_name,
        orgName: data.organizations?.name ?? "",
      };
    },
  });

export const orgMembersQuery = () =>
  queryOptions({
    queryKey: ["org-members"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("org_members")
        .select("user_id, display_name, role, active")
        .order("display_name");
      if (error) throw error;
      return data;
    },
  });

export type LeadFilters = { q: string; stage: Stage | ""; assignee: string; limit: number };

export const leadsQuery = (filters: LeadFilters) =>
  queryOptions({
    queryKey: ["leads", "list", filters],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from("leads")
        .select(LEAD_COLUMNS, { count: "exact" })
        .order("updated_at", { ascending: false })
        .limit(filters.limit);
      if (filters.stage) query = query.eq("stage", filters.stage);
      if (filters.assignee === "unassigned") query = query.is("assigned_to", null);
      else if (isUuid(filters.assignee)) query = query.eq("assigned_to", filters.assignee);
      const search = leadSearchFilter(filters.q);
      if (search) query = query.or(search);
      const { data, error, count } = await query;
      if (error) throw error;
      return { leads: data, total: count ?? data.length };
    },
  });

// Open leads assigned to this person, soonest follow-up first.
export const myLeadsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["leads", "mine", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select(LEAD_COLUMNS)
        .eq("assigned_to", userId)
        .not("stage", "in", "(won,lost)")
        .order("next_follow_up_at", { ascending: true, nullsFirst: false })
        .limit(300);
      if (error) throw error;
      return data;
    },
  });

export const leadQuery = (leadId: string) =>
  queryOptions({
    queryKey: ["leads", "detail", leadId],
    queryFn: async () => {
      if (!isUuid(leadId)) return null;
      const { data, error } = await supabase
        .from("leads")
        .select(LEAD_COLUMNS)
        .eq("id", leadId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const leadEventsQuery = (leadId: string) =>
  queryOptions({
    queryKey: ["leads", "events", leadId],
    queryFn: async () => {
      if (!isUuid(leadId)) return [];
      const { data, error } = await supabase
        .from("lead_events")
        .select("id, actor_id, kind, from_value, to_value, created_at")
        .eq("lead_id", leadId)
        .order("id", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

// Contacts logged on one lead, newest first.
export const leadActivitiesQuery = (leadId: string) =>
  queryOptions({
    queryKey: ["leads", "activities", leadId],
    queryFn: async () => {
      if (!isUuid(leadId)) return [];
      const { data, error } = await supabase
        .from("lead_activities")
        .select("id, actor_id, channel, outcome, result, reason, progressed, summary, created_at")
        .eq("lead_id", leadId)
        .order("id", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

// Contacts logged in the last 7 days on the leads this person may see.
export const recentActivitiesQuery = () =>
  queryOptions({
    queryKey: ["leads", "recent-activities"],
    queryFn: async () => {
      const since = new Date(Date.now() - 7 * 24 * 3_600_000).toISOString();
      const { data, error } = await supabase
        .from("lead_activities")
        .select("actor_id, outcome, progressed, created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });

const SUMMARY_KEYS = [
  "total",
  "open",
  "unassigned",
  "mine",
  "overdue",
  "escalated",
  "no_next_action",
  "due_next_24h",
  "new",
  "contacted",
  "qualified",
  "proposal",
  "won",
  "lost",
] as const;
export type LeadSummary = Record<(typeof SUMMARY_KEYS)[number], number>;

// Counts of the leads this person is allowed to see.
export const leadSummaryQuery = () =>
  queryOptions({
    queryKey: ["leads", "summary"],
    queryFn: async (): Promise<LeadSummary> => {
      const { data, error } = await supabase.rpc("lead_summary");
      if (error) throw error;
      const counts = data !== null && typeof data === "object" && !Array.isArray(data) ? data : {};
      const summary = {} as LeadSummary;
      for (const key of SUMMARY_KEYS) {
        const value = counts[key];
        summary[key] = typeof value === "number" ? value : 0;
      }
      return summary;
    },
  });

// Names of the open leads this person may see, for matching a spoken or typed lead name.
export const openLeadNamesQuery = () =>
  queryOptions({
    queryKey: ["leads", "open-names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("id, full_name, phone_e164, assigned_to")
        .not("stage", "in", "(won,lost)")
        .order("updated_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });

// How many contacts this person has logged since the start of their own day.
export const myContactsTodayQuery = (userId: string) =>
  queryOptions({
    queryKey: ["leads", "my-contacts-today", userId],
    queryFn: async () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const { count, error } = await supabase
        .from("lead_activities")
        .select("id", { count: "exact", head: true })
        .eq("actor_id", userId)
        .gte("created_at", start);
      if (error) throw error;
      return count ?? 0;
    },
  });

// Every after-call report this person may see (managers: the workspace; agents: their leads).
export const reportsQuery = (filters: ReportFilters) =>
  queryOptions({
    queryKey: ["leads", "reports", filters],
    queryFn: async () => {
      let query = supabase
        .from("lead_activities")
        .select(
          "id, lead_id, actor_id, channel, outcome, result, reason, progressed, summary, next_action, next_due_at, created_at, lead:leads(full_name, phone_e164)",
        )
        .order("created_at", { ascending: filters.oldestFirst })
        .limit(REPORT_LIMIT);
      const start = periodStart(filters.period, new Date());
      if (start) query = query.gte("created_at", start.toISOString());
      if (filters.agent) query = query.eq("actor_id", filters.agent);
      if (filters.result) query = query.eq("result", filters.result);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
