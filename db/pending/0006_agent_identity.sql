-- PREPARED, NOT APPLIED.
-- This file is not in drizzle/migrations, so nothing runs it. It is the database change that
-- employee ID + PIN sign-in, shared team photos and device call signals wait for. To turn those
-- on, the owner asks Lovable to apply it; until then the app keeps `PIN_LOGIN_ENABLED = false`
-- (src/lib/pin-login.ts) and shows those parts as "not turned on yet".
-- Checked only against a throwaway local database by db/pending/test-agent-identity.sh.

create extension if not exists pgcrypto with schema extensions;

-- 1. Employee sign-in IDs and PINs ---------------------------------------------------------
-- PIN hashes are readable by nobody through the data API: no grants to signed-in users and no
-- policies. Everything goes through the functions below.
create table public.agent_logins (
  user_id uuid primary key,
  org_id uuid not null,
  login_id text not null unique,
  pin_hash text not null,
  must_change boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  pin_set_at timestamptz not null default now(),
  set_by uuid not null,
  created_at timestamptz not null default now(),
  constraint agent_logins_login_id_format check (login_id ~ '^[a-z0-9]{4,12}$'),
  foreign key (org_id, user_id) references public.org_members (org_id, user_id) on delete cascade
);
grant all on public.agent_logins to service_role;
alter table public.agent_logins enable row level security;

-- Audit trail: who gave, reset or changed a PIN, and sign-in successes, failures and lockouts.
create table public.agent_login_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id),
  user_id uuid not null,
  actor_id uuid,
  kind text not null check (kind in ('provisioned', 'pin_reset', 'pin_changed', 'login_ok', 'login_failed', 'locked')),
  created_at timestamptz not null default now()
);
create index agent_login_events_org_idx on public.agent_login_events (org_id, created_at desc);
grant select on public.agent_login_events to authenticated;
grant all on public.agent_login_events to service_role;
alter table public.agent_login_events enable row level security;
create policy "Managers can read their organization's sign-in history"
on public.agent_login_events for select to authenticated
using (org_id = (select public.my_org_id()) and (select public.my_org_role()) = 'manager');

-- Six digits, not one repeated digit and not the obvious runs.
create or replace function public.pin_is_acceptable(p_pin text)
returns boolean language sql immutable
as $$
  select coalesce(p_pin ~ '^[0-9]{6}$' and p_pin !~ '^(.)\1{5}$'
    and p_pin not in ('123456', '654321', '012345', '543210'), false)
$$;

-- One wrong PIN. The fifth in a row locks the ID for 15 minutes.
create or replace function public._agent_login_fail(p_user_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v public.agent_logins;
begin
  update public.agent_logins set failed_attempts = failed_attempts + 1
  where user_id = p_user_id returning * into v;
  if v.failed_attempts >= 5 then
    update public.agent_logins
    set failed_attempts = 0, locked_until = now() + interval '15 minutes'
    where user_id = p_user_id;
  end if;
  insert into public.agent_login_events (org_id, user_id, actor_id, kind)
  values (v.org_id, p_user_id, null, case when v.failed_attempts >= 5 then 'locked' else 'login_failed' end);
end $$;
revoke execute on function public._agent_login_fail(uuid) from public, anon, authenticated;

-- A manager gives an active member of their own organization an ID and a starting PIN, or
-- resets them. The member must choose a new PIN at next sign-in.
create or replace function public.agent_login_provision(p_user_id uuid, p_login_id text, p_pin text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
  v_login text := lower(btrim(coalesce(p_login_id, '')));
  v_existing boolean;
begin
  if v_org is null then raise exception 'not_a_member'; end if;
  if public.my_org_role() <> 'manager' then raise exception 'manager_only'; end if;
  if not exists (select 1 from public.org_members
                 where org_id = v_org and user_id = p_user_id and active) then
    raise exception 'invalid_member';
  end if;
  if v_login !~ '^[a-z0-9]{4,12}$' then raise exception 'invalid_login_id'; end if;
  if not public.pin_is_acceptable(p_pin) then raise exception 'weak_pin'; end if;
  if exists (select 1 from public.agent_logins where login_id = v_login and user_id <> p_user_id) then
    raise exception 'login_id_taken';
  end if;
  select exists (select 1 from public.agent_logins where user_id = p_user_id) into v_existing;
  insert into public.agent_logins (user_id, org_id, login_id, pin_hash, set_by)
  values (p_user_id, v_org, v_login, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), auth.uid())
  on conflict (user_id) do update
  set org_id = excluded.org_id, login_id = excluded.login_id, pin_hash = excluded.pin_hash,
      must_change = true, failed_attempts = 0, locked_until = null, pin_set_at = now(),
      set_by = excluded.set_by;
  insert into public.agent_login_events (org_id, user_id, actor_id, kind)
  values (v_org, p_user_id, auth.uid(), case when v_existing then 'pin_reset' else 'provisioned' end);
end $$;
revoke execute on function public.agent_login_provision(uuid, text, text) from public, anon;
grant execute on function public.agent_login_provision(uuid, text, text) to authenticated, service_role;

-- The signed-in person changes their own PIN. Returns 'ok', 'invalid' (wrong current PIN, which
-- counts toward the lockout) or 'locked'; it returns rather than raises so the count is kept.
create or replace function public.agent_login_change_pin(p_current text, p_new text)
returns text language plpgsql security definer set search_path = public
as $$
declare
  v public.agent_logins;
begin
  select * into v from public.agent_logins where user_id = auth.uid() for update;
  if not found then raise exception 'no_login_id'; end if;
  if v.locked_until is not null and v.locked_until > now() then return 'locked'; end if;
  if not public.pin_is_acceptable(p_new) or p_new = p_current then raise exception 'weak_pin'; end if;
  if v.pin_hash <> extensions.crypt(coalesce(p_current, ''), v.pin_hash) then
    perform public._agent_login_fail(v.user_id);
    return 'invalid';
  end if;
  update public.agent_logins
  set pin_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), must_change = false,
      failed_attempts = 0, locked_until = null, pin_set_at = now(), set_by = auth.uid()
  where user_id = v.user_id;
  insert into public.agent_login_events (org_id, user_id, actor_id, kind)
  values (v.org_id, v.user_id, auth.uid(), 'pin_changed');
  return 'ok';
end $$;
revoke execute on function public.agent_login_change_pin(text, text) from public, anon;
grant execute on function public.agent_login_change_pin(text, text) to authenticated, service_role;

-- IDs and their state without the hashes: a manager sees their organization, anyone sees their own.
create or replace function public.agent_login_overview()
returns table (user_id uuid, login_id text, must_change boolean, locked_until timestamptz,
               last_login_at timestamptz, pin_set_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select l.user_id, l.login_id, l.must_change, l.locked_until, l.last_login_at, l.pin_set_at
  from public.agent_logins l
  where l.org_id = public.my_org_id()
    and (public.my_org_role() = 'manager' or l.user_id = auth.uid())
$$;
revoke execute on function public.agent_login_overview() from public, anon;
grant execute on function public.agent_login_overview() to authenticated, service_role;

-- Checks an ID and PIN for the sign-in server only (never callable from a browser). It returns
-- instead of raising so that a failed attempt is always recorded. An unknown ID costs the same
-- hashing work as a known one.
create or replace function public.pin_login_verify(p_login_id text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v public.agent_logins;
  v_locked timestamptz;
begin
  select l.* into v
  from public.agent_logins l
  join public.org_members m on m.org_id = l.org_id and m.user_id = l.user_id and m.active
  where l.login_id = lower(btrim(coalesce(p_login_id, '')))
  for update of l;
  if not found then
    perform extensions.crypt(coalesce(p_pin, ''), extensions.gen_salt('bf', 10));
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if v.locked_until is not null and v.locked_until > now() then
    return jsonb_build_object('ok', false, 'code', 'locked', 'locked_until', v.locked_until);
  end if;
  if v.pin_hash = extensions.crypt(coalesce(p_pin, ''), v.pin_hash) then
    update public.agent_logins
    set failed_attempts = 0, locked_until = null, last_login_at = now()
    where user_id = v.user_id;
    insert into public.agent_login_events (org_id, user_id, actor_id, kind)
    values (v.org_id, v.user_id, v.user_id, 'login_ok');
    return jsonb_build_object('ok', true, 'user_id', v.user_id, 'must_change', v.must_change);
  end if;
  perform public._agent_login_fail(v.user_id);
  select locked_until into v_locked from public.agent_logins where user_id = v.user_id;
  if v_locked is not null and v_locked > now() then
    return jsonb_build_object('ok', false, 'code', 'locked', 'locked_until', v_locked);
  end if;
  return jsonb_build_object('ok', false, 'code', 'invalid');
end $$;
revoke execute on function public.pin_login_verify(text, text) from public, anon, authenticated;
grant execute on function public.pin_login_verify(text, text) to service_role;

-- 2. Live call signals -----------------------------------------------------------------------
-- One row per person, written only by that person's own signed-in device through the function,
-- stamped with the server's time. Nothing writes it yet: no device app reports calls.
create table public.call_signals (
  user_id uuid primary key,
  org_id uuid not null references public.organizations (id),
  state text not null check (state in ('on_call', 'idle')),
  reported_at timestamptz not null default now()
);
grant select on public.call_signals to authenticated;
grant all on public.call_signals to service_role;
alter table public.call_signals enable row level security;
create policy "Members can see their organization's call signals"
on public.call_signals for select to authenticated
using (org_id = (select public.my_org_id()));

create or replace function public.call_signal_report(p_state text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
begin
  if v_org is null then raise exception 'not_a_member'; end if;
  if p_state not in ('on_call', 'idle') then raise exception 'invalid_signal'; end if;
  insert into public.call_signals (user_id, org_id, state) values (auth.uid(), v_org, p_state)
  on conflict (user_id) do update
  set org_id = excluded.org_id, state = excluded.state, reported_at = now();
end $$;
revoke execute on function public.call_signal_report(text) from public, anon;
grant execute on function public.call_signal_report(text) to authenticated, service_role;

-- 3. Shared team photos ----------------------------------------------------------------------
-- A profile photo lives at <userId>/profile/avatar in the private user-files bucket. Members of
-- the same organization may view each other's photo; every other file stays owner-only.
drop policy "Users can view their own files" on storage.objects;
create policy "Users can view their own files and teammates' profile photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'user-files'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (
      (storage.foldername(name))[2] = 'profile'
      and (storage.foldername(name))[1] in (
        select m.user_id::text from public.org_members m
        where m.org_id = (select public.my_org_id())
      )
    )
  )
);
