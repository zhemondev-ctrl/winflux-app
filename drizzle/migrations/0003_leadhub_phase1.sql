create type public.org_role as enum ('manager', 'agent');
create type public.lead_stage as enum ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
grant select on public.organizations to authenticated;
grant all on public.organizations to service_role;
alter table public.organizations enable row level security;

-- Phase 1: a person belongs to exactly one organization, so their scope is never ambiguous.
create table public.org_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null unique,
  role public.org_role not null default 'agent',
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
grant select on public.org_members to authenticated;
grant all on public.org_members to service_role;
alter table public.org_members enable row level security;

create or replace function public.my_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select org_id from public.org_members where user_id = auth.uid() and active
$$;

create or replace function public.my_org_role()
returns public.org_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.org_members where user_id = auth.uid() and active
$$;

revoke execute on function public.my_org_id() from public, anon;
revoke execute on function public.my_org_role() from public, anon;
grant execute on function public.my_org_id() to authenticated, service_role;
grant execute on function public.my_org_role() to authenticated, service_role;

create policy "Members can see their organization"
on public.organizations for select to authenticated
using (id = (select public.my_org_id()));

create policy "Members can see their organization's members"
on public.org_members for select to authenticated
using (org_id = (select public.my_org_id()));

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_entered text not null check (length(phone_entered) <= 40),
  email text not null default '' check (email = '' or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  source text not null default '' check (length(source) <= 80),
  notes text not null default '' check (length(notes) <= 2000),
  stage public.lead_stage not null default 'new',
  assigned_to uuid,
  next_follow_up_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, phone_e164),
  foreign key (org_id, assigned_to) references public.org_members (org_id, user_id)
);
create index leads_org_assigned_idx on public.leads (org_id, assigned_to);
create index leads_org_stage_idx on public.leads (org_id, stage);
create index leads_org_follow_up_idx on public.leads (org_id, next_follow_up_at) where next_follow_up_at is not null;
grant select on public.leads to authenticated;
grant all on public.leads to service_role;
alter table public.leads enable row level security;

create policy "Managers see their organization's leads, agents see their own"
on public.leads for select to authenticated
using (
  org_id = (select public.my_org_id())
  and ((select public.my_org_role()) = 'manager' or assigned_to = (select auth.uid()))
);

create table public.lead_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  actor_id uuid not null,
  kind text not null check (kind in ('created', 'updated', 'assigned', 'stage_changed', 'follow_up_set')),
  from_value text,
  to_value text,
  created_at timestamptz not null default now()
);
create index lead_events_lead_idx on public.lead_events (lead_id, id desc);
create index lead_events_org_idx on public.lead_events (org_id);
grant select on public.lead_events to authenticated;
grant select on public.lead_events to service_role;
alter table public.lead_events enable row level security;

create policy "History is visible with its lead"
on public.lead_events for select to authenticated
using (
  org_id = (select public.my_org_id())
  and lead_id in (select id from public.leads)
);

-- History is append-only: no role may rewrite an entry.
create or replace function public.lead_events_block_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'lead_history_is_append_only' using errcode = '42501';
end;
$$;
create trigger lead_events_no_update
before update on public.lead_events
for each row execute function public.lead_events_block_update();

-- One stored form per phone number. Bangladesh local mobiles (01XXXXXXXXX) become +8801XXXXXXXXX;
-- other countries need a leading + or 00. Returns null when the text is not a usable number.
create or replace function public.normalize_phone(p text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  s text;
  d text;
begin
  if p is null then return null; end if;
  s := btrim(p);
  if s !~ '^\+?[0-9 ().-]+$' then return null; end if;
  d := regexp_replace(s, '[^0-9]', '', 'g');
  if left(s, 1) = '+' then
    null;
  elsif left(d, 2) = '00' then
    d := substr(d, 3);
  elsif d ~ '^01[3-9][0-9]{8}$' then
    d := '880' || substr(d, 2);
  elsif d ~ '^8801[3-9][0-9]{8}$' then
    null;
  else
    return null;
  end if;
  if d ~ '^8800' then d := '880' || substr(d, 5); end if;
  if d ~ '^8801' and d !~ '^8801[3-9][0-9]{8}$' then return null; end if;
  if d !~ '^[1-9][0-9]{7,14}$' then return null; end if;
  return '+' || d;
end;
$$;

-- Internal: locks a lead the caller may change. The same error covers "does not exist" and "not yours".
create or replace function public._lead_for_write(p_lead_id uuid, p_org uuid, p_role public.org_role)
returns public.leads
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads;
begin
  select * into v_lead from public.leads
  where id = p_lead_id and org_id = p_org
    and (p_role = 'manager' or assigned_to = auth.uid())
  for update;
  if not found then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  return v_lead;
end;
$$;
revoke execute on function public._lead_for_write(uuid, uuid, public.org_role) from public, anon, authenticated;

create or replace function public.lead_create(
  p_full_name text,
  p_phone text,
  p_email text default '',
  p_source text default '',
  p_notes text default '',
  p_next_follow_up_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_role public.org_role;
  v_phone text;
  v_id uuid;
  v_assignee uuid;
begin
  select org_id, role into v_org, v_role
  from public.org_members where user_id = auth.uid() and active;
  if v_org is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_phone := public.normalize_phone(p_phone);
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  -- An agent's own lead is assigned to them so it stays visible to them.
  if v_role = 'agent' then
    v_assignee := auth.uid();
  end if;
  begin
    insert into public.leads (org_id, full_name, phone_e164, phone_entered, email, source, notes, assigned_to, next_follow_up_at, created_by)
    values (v_org, btrim(coalesce(p_full_name, '')), v_phone, left(btrim(p_phone), 40), lower(btrim(coalesce(p_email, ''))),
            btrim(coalesce(p_source, '')), btrim(coalesce(p_notes, '')), v_assignee, p_next_follow_up_at, auth.uid())
    returning id into v_id;
  exception
    when unique_violation then
      raise exception 'duplicate_lead' using errcode = '23505';
    when check_violation then
      raise exception 'invalid_lead' using errcode = '22023';
  end;
  insert into public.lead_events (org_id, lead_id, actor_id, kind, to_value)
  values (v_org, v_id, auth.uid(), 'created', v_phone);
  if v_assignee is not null then
    insert into public.lead_events (org_id, lead_id, actor_id, kind, to_value)
    values (v_org, v_id, auth.uid(), 'assigned', v_assignee::text);
  end if;
  if p_next_follow_up_at is not null then
    insert into public.lead_events (org_id, lead_id, actor_id, kind, to_value)
    values (v_org, v_id, auth.uid(), 'follow_up_set', p_next_follow_up_at::text);
  end if;
  return v_id;
end;
$$;

create or replace function public.lead_update(
  p_lead_id uuid,
  p_full_name text,
  p_phone text,
  p_email text default '',
  p_source text default '',
  p_notes text default ''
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
  v_phone text;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_source text := btrim(coalesce(p_source, ''));
  v_notes text := btrim(coalesce(p_notes, ''));
  v_changed text[];
begin
  select org_id, role into v_org, v_role
  from public.org_members where user_id = auth.uid() and active;
  if v_org is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_lead := public._lead_for_write(p_lead_id, v_org, v_role);
  v_phone := public.normalize_phone(p_phone);
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_changed := array_remove(array[
    case when v_lead.full_name <> v_name then 'name' end,
    case when v_lead.phone_e164 <> v_phone then 'phone' end,
    case when v_lead.email <> v_email then 'email' end,
    case when v_lead.source <> v_source then 'source' end,
    case when v_lead.notes <> v_notes then 'notes' end
  ], null);
  if cardinality(v_changed) = 0 then return; end if;
  begin
    update public.leads
    set full_name = v_name, phone_e164 = v_phone,
        phone_entered = case when v_lead.phone_e164 <> v_phone then left(btrim(p_phone), 40) else phone_entered end,
        email = v_email, source = v_source, notes = v_notes, updated_at = now()
    where id = p_lead_id;
  exception
    when unique_violation then
      raise exception 'duplicate_lead' using errcode = '23505';
    when check_violation then
      raise exception 'invalid_lead' using errcode = '22023';
  end;
  insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
  values (v_org, p_lead_id, auth.uid(), 'updated',
          case when v_lead.phone_e164 <> v_phone then v_lead.phone_e164 end,
          array_to_string(v_changed, ','));
end;
$$;

create or replace function public.lead_assign(p_lead_id uuid, p_assignee uuid)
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
  if p_assignee is not null and not exists (
    select 1 from public.org_members where org_id = v_org and user_id = p_assignee and active
  ) then
    raise exception 'invalid_assignee' using errcode = '22023';
  end if;
  if v_lead.assigned_to is not distinct from p_assignee then return; end if;
  update public.leads set assigned_to = p_assignee, updated_at = now() where id = p_lead_id;
  insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
  values (v_org, p_lead_id, auth.uid(), 'assigned', v_lead.assigned_to::text, p_assignee::text);
end;
$$;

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
  if v_lead.stage in ('won', 'lost') and v_role <> 'manager' then
    raise exception 'reopen_manager_only' using errcode = '42501';
  end if;
  if v_closing then
    update public.leads set stage = p_stage, next_follow_up_at = null, updated_at = now() where id = p_lead_id;
  else
    update public.leads set stage = p_stage, updated_at = now() where id = p_lead_id;
  end if;
  insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
  values (v_org, p_lead_id, auth.uid(), 'stage_changed', v_lead.stage::text, p_stage::text);
  if v_closing and v_lead.next_follow_up_at is not null then
    insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
    values (v_org, p_lead_id, auth.uid(), 'follow_up_set', v_lead.next_follow_up_at::text, null);
  end if;
end;
$$;

create or replace function public.lead_set_follow_up(p_lead_id uuid, p_at timestamptz)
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
  v_lead := public._lead_for_write(p_lead_id, v_org, v_role);
  if p_at is not null and v_lead.stage in ('won', 'lost') then
    raise exception 'lead_closed' using errcode = '22023';
  end if;
  if v_lead.next_follow_up_at is not distinct from p_at then return; end if;
  update public.leads set next_follow_up_at = p_at, updated_at = now() where id = p_lead_id;
  insert into public.lead_events (org_id, lead_id, actor_id, kind, from_value, to_value)
  values (v_org, p_lead_id, auth.uid(), 'follow_up_set', v_lead.next_follow_up_at::text, p_at::text);
end;
$$;

-- Counts of the leads the caller is allowed to see (row-level security applies).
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

revoke execute on function public.lead_create(text, text, text, text, text, timestamptz) from public, anon;
revoke execute on function public.lead_update(uuid, text, text, text, text, text) from public, anon;
revoke execute on function public.lead_assign(uuid, uuid) from public, anon;
revoke execute on function public.lead_set_stage(uuid, public.lead_stage) from public, anon;
revoke execute on function public.lead_set_follow_up(uuid, timestamptz) from public, anon;
revoke execute on function public.lead_summary() from public, anon;
revoke execute on function public.normalize_phone(text) from public, anon;
grant execute on function public.lead_create(text, text, text, text, text, timestamptz) to authenticated;
grant execute on function public.lead_update(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.lead_assign(uuid, uuid) to authenticated;
grant execute on function public.lead_set_stage(uuid, public.lead_stage) to authenticated;
grant execute on function public.lead_set_follow_up(uuid, timestamptz) to authenticated;
grant execute on function public.lead_summary() to authenticated;
grant execute on function public.normalize_phone(text) to authenticated, service_role;