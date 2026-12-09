alter table public.leads add column next_action text not null default '';
alter table public.leads add column last_activity_at timestamptz;

create table public.lead_activities (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  actor_id uuid not null,
  channel text not null check (channel in ('call', 'message', 'meeting', 'site_visit')),
  outcome text not null check (outcome in ('spoke', 'no_answer')),
  progressed boolean not null default false,
  summary text not null default '' check (length(summary) <= 2000),
  next_action text not null default '' check (next_action in ('', 'call_back', 'send_details', 'site_visit', 'meeting', 'send_offer', 'collect_booking', 'other')),
  next_due_at timestamptz,
  created_at timestamptz not null default now()
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, id desc);
create index lead_activities_org_created_idx on public.lead_activities (org_id, created_at desc);
revoke all on public.lead_activities from anon, authenticated;
grant select on public.lead_activities to authenticated;
revoke all on public.lead_activities from service_role;
grant select on public.lead_activities to service_role;
alter table public.lead_activities enable row level security;

create policy "Activities are visible with their lead"
on public.lead_activities for select to authenticated
using (
  org_id = (select public.my_org_id())
  and lead_id in (select id from public.leads)
);

-- Next Action Engine: a logged contact on an open lead must leave a next action with a deadline.
create or replace function public.lead_log_activity(
  p_lead_id uuid,
  p_channel text,
  p_outcome text,
  p_progressed boolean,
  p_summary text,
  p_stage public.lead_stage,
  p_next_action text,
  p_next_due_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_role public.org_role;
  v_lead public.leads;
  v_stage public.lead_stage;
  v_closing boolean;
  v_action text := coalesce(p_next_action, '');
  v_due timestamptz := p_next_due_at;
  v_summary text := btrim(coalesce(p_summary, ''));
  v_progressed boolean := coalesce(p_progressed, false);
begin
  select org_id, role into v_org, v_role
  from public.org_members where user_id = auth.uid() and active;
  if v_org is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_lead := public._lead_for_write(p_lead_id, v_org, v_role);
  v_stage := coalesce(p_stage, v_lead.stage);
  v_closing := v_stage in ('won', 'lost');
  if v_lead.stage in ('won', 'lost') then
    if v_closing then
      raise exception 'lead_closed' using errcode = '22023';
    end if;
    if v_role <> 'manager' then
      raise exception 'reopen_manager_only' using errcode = '42501';
    end if;
  end if;
  if p_outcome = 'no_answer' then
    v_progressed := false;
  elsif v_summary = '' then
    raise exception 'summary_required' using errcode = '22023';
  end if;
  if v_closing then
    v_action := '';
    v_due := null;
  elsif v_action = '' or v_due is null or v_due <= now() or v_due > now() + interval '14 days' then
    raise exception 'next_action_required' using errcode = '22023';
  end if;
  begin
    insert into public.lead_activities (org_id, lead_id, actor_id, channel, outcome, progressed, summary, next_action, next_due_at)
    values (v_org, p_lead_id, auth.uid(), p_channel, p_outcome, v_progressed, v_summary, v_action, v_due);
  exception
    when check_violation or not_null_violation then
      raise exception 'invalid_activity' using errcode = '22023';
  end;
  update public.leads
  set stage = v_stage, next_action = v_action, next_follow_up_at = v_due,
      last_activity_at = now(), updated_at = now()
  where id = p_lead_id;
  if v_stage <> v_lead.stage then
    insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
    values (v_org, p_lead_id, auth.uid(), 'stage_changed', v_lead.stage::text, v_stage::text);
  end if;
  if v_lead.next_follow_up_at is distinct from v_due then
    insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
    values (v_org, p_lead_id, auth.uid(), 'follow_up_set', v_lead.next_follow_up_at::text, v_due::text);
  end if;
end;
$$;
revoke execute on function public.lead_log_activity(uuid, text, text, boolean, text, public.lead_stage, text, timestamptz) from public, anon;
grant execute on function public.lead_log_activity(uuid, text, text, boolean, text, public.lead_stage, text, timestamptz) to authenticated;

create or replace function public.lead_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'total', count(*),
    'open', count(*) filter (where stage not in ('won', 'lost')),
    'unassigned', count(*) filter (where assigned_to is null and stage not in ('won', 'lost')),
    'mine', count(*) filter (where assigned_to = auth.uid() and stage not in ('won', 'lost')),
    'overdue', count(*) filter (where next_follow_up_at < now()),
    'escalated', count(*) filter (where next_follow_up_at < now() - interval '24 hours'),
    'no_next_action', count(*) filter (where next_follow_up_at is null and stage not in ('won', 'lost')),
    'due_next_24h', count(*) filter (where next_follow_up_at >= now() and next_follow_up_at < now() + interval '24 hours'),
    'new', count(*) filter (where stage = 'new'),
    'contacted', count(*) filter (where stage = 'contacted'),
    'qualified', count(*) filter (where stage = 'qualified'),
    'proposal', count(*) filter (where stage = 'proposal'),
    'won', count(*) filter (where stage = 'won'),
    'lost', count(*) filter (where stage = 'lost')
  )
  from public.leads
$$;