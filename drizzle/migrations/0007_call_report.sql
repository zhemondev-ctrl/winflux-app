-- Quick after-call report: detailed call results, reasons, do-not-contact and safe retries.
-- Additive: `lead_activities.outcome` keeps meaning "was the client reached" for existing reports.

alter table public.lead_activities
  add column result text,
  add column reason text not null default '',
  add column report_id uuid;
update public.lead_activities
set result = case outcome when 'spoke' then 'connected' else 'no_answer' end
where result is null;
alter table public.lead_activities
  add constraint lead_activities_result_check check (
    result is null or result in ('connected', 'no_answer', 'phone_off', 'wrong_number', 'not_interested', 'callback', 'do_not_contact')
  ),
  add constraint lead_activities_reason_check check (
    reason in ('', 'unknown', 'price', 'location', 'size', 'timing', 'bought_elsewhere', 'other')
  );
create unique index lead_activities_report_id_key on public.lead_activities (report_id) where report_id is not null;

alter table public.leads
  add column do_not_contact boolean not null default false,
  add column do_not_contact_at timestamptz,
  add column lost_reason text not null default '';
alter table public.leads
  add constraint leads_lost_reason_check check (
    lost_reason in ('', 'wrong_number', 'do_not_contact', 'unknown', 'price', 'location', 'size', 'timing', 'bought_elsewhere', 'other')
  );

alter table public.lead_events drop constraint lead_events_kind_check;
alter table public.lead_events
  add constraint lead_events_kind_check check (
    kind in ('created', 'updated', 'assigned', 'stage_changed', 'follow_up_set', 'do_not_contact_set', 'do_not_contact_cleared')
  );

create index if not exists agent_logins_org_user_idx on public.agent_logins (org_id, user_id);

-- Saves one report and, in the same transaction, the lead's next action, stage and history.
-- Returns 'saved', or 'already_saved' when the same report (p_report_id) was sent again.
create or replace function public.lead_report_contact(
  p_lead_id uuid,
  p_report_id uuid,
  p_channel text,
  p_result text,
  p_progressed boolean default false,
  p_summary text default '',
  p_reason text default '',
  p_verified boolean default false,
  p_stage public.lead_stage default null,
  p_next_action text default '',
  p_next_due_at timestamptz default null
)
returns text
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
  v_terminal boolean;
  v_result text := coalesce(p_result, '');
  v_reason text := coalesce(p_reason, '');
  v_action text := coalesce(p_next_action, '');
  v_due timestamptz := p_next_due_at;
  v_summary text := btrim(coalesce(p_summary, ''));
  v_report uuid := coalesce(p_report_id, gen_random_uuid());
  v_existing public.lead_activities;
begin
  select org_id, role into v_org, v_role
  from public.org_members where user_id = auth.uid() and active;
  if v_org is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  -- Locks the lead, so two submissions of one report cannot both pass the check below.
  v_lead := public._lead_for_write(p_lead_id, v_org, v_role);
  select * into v_existing from public.lead_activities where report_id = v_report;
  if found then
    if v_existing.lead_id = p_lead_id and v_existing.actor_id = auth.uid() then
      return 'already_saved';
    end if;
    raise exception 'invalid_activity' using errcode = '22023';
  end if;
  if v_result not in ('connected', 'no_answer', 'phone_off', 'wrong_number', 'not_interested', 'callback', 'do_not_contact') then
    raise exception 'invalid_activity' using errcode = '22023';
  end if;
  if v_lead.do_not_contact then
    raise exception 'do_not_contact' using errcode = '42501';
  end if;
  if v_result in ('phone_off', 'wrong_number') and p_channel is distinct from 'call' then
    raise exception 'invalid_activity' using errcode = '22023';
  end if;
  if v_result = 'wrong_number' and not coalesce(p_verified, false) then
    raise exception 'wrong_number_unverified' using errcode = '22023';
  end if;
  if v_result = 'not_interested' then
    if v_reason not in ('unknown', 'price', 'location', 'size', 'timing', 'bought_elsewhere', 'other') then
      raise exception 'reason_required' using errcode = '22023';
    end if;
  else
    v_reason := '';
  end if;
  if v_summary = '' and (v_result in ('connected', 'do_not_contact') or v_reason = 'other') then
    raise exception 'summary_required' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.lead_activities
    where lead_id = p_lead_id and actor_id = auth.uid() and channel = p_channel
      and result = v_result and summary = v_summary and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'duplicate_report' using errcode = '23505';
  end if;

  v_terminal := v_result in ('wrong_number', 'not_interested', 'do_not_contact');
  v_stage := case when v_terminal then 'lost'::public.lead_stage else coalesce(p_stage, v_lead.stage) end;
  v_closing := v_stage in ('won', 'lost');
  if v_lead.stage in ('won', 'lost') then
    if v_closing then
      raise exception 'lead_closed' using errcode = '22023';
    end if;
    if v_role <> 'manager' then
      raise exception 'reopen_manager_only' using errcode = '42501';
    end if;
  end if;
  if v_result = 'callback' then
    v_action := 'call_back';
  end if;
  if v_closing then
    v_action := '';
    v_due := null;
  elsif v_action = '' or v_due is null or v_due <= now() or v_due > now() + interval '14 days' then
    raise exception 'next_action_required' using errcode = '22023';
  end if;
  begin
    insert into public.lead_activities
      (org_id, lead_id, actor_id, channel, outcome, result, reason, report_id, progressed, summary, next_action, next_due_at)
    values
      (v_org, p_lead_id, auth.uid(), p_channel,
       case when v_result in ('connected', 'callback', 'not_interested', 'do_not_contact') then 'spoke' else 'no_answer' end,
       v_result, v_reason, v_report, v_result = 'connected' and coalesce(p_progressed, false), v_summary, v_action, v_due);
  exception
    when check_violation or not_null_violation or unique_violation then
      raise exception 'invalid_activity' using errcode = '22023';
  end;
  update public.leads
  set stage = v_stage, next_action = v_action, next_follow_up_at = v_due,
      lost_reason = case when not v_terminal then '' when v_result = 'not_interested' then v_reason else v_result end,
      do_not_contact = (v_result = 'do_not_contact'),
      do_not_contact_at = case when v_result = 'do_not_contact' then now() end,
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
  if v_result = 'do_not_contact' then
    insert into public.lead_events (org_id, lead_id, actor_id, kind)
    values (v_org, p_lead_id, auth.uid(), 'do_not_contact_set');
  end if;
  return 'saved';
end;
$$;
revoke execute on function public.lead_report_contact(uuid, uuid, text, text, boolean, text, text, boolean, public.lead_stage, text, timestamptz) from public, anon;
grant execute on function public.lead_report_contact(uuid, uuid, text, text, boolean, text, text, boolean, public.lead_stage, text, timestamptz) to authenticated;

-- The earlier, simpler entry point (published app, assistant tools) now follows the same rules.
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
begin
  perform public.lead_report_contact(
    p_lead_id, null, p_channel,
    case p_outcome when 'spoke' then 'connected' when 'no_answer' then 'no_answer' else '' end,
    p_progressed, p_summary, '', false, p_stage, p_next_action, p_next_due_at
  );
end;
$$;

-- A manager may allow contact again; the lead stays lost until the manager reopens it.
create or replace function public.lead_clear_do_not_contact(p_lead_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_role public.org_role;
  v_lead public.leads;
begin
  select org_id, role into v_org, v_role
  from public.org_members where user_id = auth.uid() and active;
  if v_org is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if v_role <> 'manager' then
    raise exception 'manager_only' using errcode = '42501';
  end if;
  v_lead := public._lead_for_write(p_lead_id, v_org, v_role);
  if not v_lead.do_not_contact then return; end if;
  update public.leads
  set do_not_contact = false, do_not_contact_at = null, updated_at = now()
  where id = p_lead_id;
  insert into public.lead_events (org_id, lead_id, actor_id, kind)
  values (v_org, p_lead_id, auth.uid(), 'do_not_contact_cleared');
end;
$$;
revoke execute on function public.lead_clear_do_not_contact(uuid) from public, anon;
grant execute on function public.lead_clear_do_not_contact(uuid) to authenticated;

-- A do-not-contact lead cannot be reopened by changing its stage.
create or replace function public.lead_set_stage(p_lead_id uuid, p_stage public.lead_stage)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_role public.org_role;
  v_lead public.leads;
  v_closing boolean := p_stage in ('won', 'lost');
begin
  select org_id, role into v_org, v_role
  from public.org_members where user_id = auth.uid() and active;
  if v_org is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_lead := public._lead_for_write(p_lead_id, v_org, v_role);
  if v_lead.stage = p_stage then return; end if;
  if v_lead.do_not_contact then
    raise exception 'do_not_contact' using errcode = '42501';
  end if;
  if v_lead.stage in ('won', 'lost') and v_role <> 'manager' then
    raise exception 'reopen_manager_only' using errcode = '42501';
  end if;
  if v_closing then
    update public.leads set stage = p_stage, next_follow_up_at = null, updated_at = now() where id = p_lead_id;
  else
    update public.leads set stage = p_stage, lost_reason = '', updated_at = now() where id = p_lead_id;
  end if;
  insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
  values (v_org, p_lead_id, auth.uid(), 'stage_changed', v_lead.stage::text, p_stage::text);
  if v_closing and v_lead.next_follow_up_at is not null then
    insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
    values (v_org, p_lead_id, auth.uid(), 'follow_up_set', v_lead.next_follow_up_at::text, null);
  end if;
end;
$$;