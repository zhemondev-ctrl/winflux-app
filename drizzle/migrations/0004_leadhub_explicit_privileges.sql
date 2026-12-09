revoke all on public.organizations, public.org_members, public.leads, public.lead_events from anon, authenticated;
grant select on public.organizations, public.org_members, public.leads, public.lead_events to authenticated;
revoke all on public.lead_events from service_role;
grant select on public.lead_events to service_role;
revoke execute on function public.lead_events_block_update() from public, anon, authenticated;