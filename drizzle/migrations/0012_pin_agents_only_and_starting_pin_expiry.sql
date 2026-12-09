-- ID + PIN hardening: only agents get a sign-in ID from a manager, a starting PIN lasts 24 hours,
-- and a session that still has to change its PIN (or predates a reset) reaches nothing else.

alter table public.agent_logins add column sessions_after timestamptz;
comment on column public.agent_logins.sessions_after is
  'Set when a manager sets or resets the PIN: sessions that started before it are held back.';

alter table public.agent_login_events drop constraint agent_login_events_kind_check;
alter table public.agent_login_events add constraint agent_login_events_kind_check
  check (kind in ('provisioned', 'pin_reset', 'pin_changed', 'login_ok', 'login_failed', 'locked', 'pin_expired'));

-- When the caller's session began: the session's own start, or the token's issue time without one.
create or replace function public._session_started()
returns timestamptz language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select s.created_at from auth.sessions s
     where s.id = case when auth.jwt() ->> 'session_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                       then (auth.jwt() ->> 'session_id')::uuid end),
    case when auth.jwt() ->> 'iat' ~ '^[0-9]{1,12}$'
         then to_timestamp((auth.jwt() ->> 'iat')::bigint) end)
$$;
revoke execute on function public._session_started() from public, anon, authenticated;

-- True while the caller must first change a starting PIN, or signed in before their PIN was reset.
create or replace function public.session_is_restricted()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.agent_logins l
    where l.user_id = (select auth.uid())
      and (l.must_change
           or (l.sessions_after is not null
               and coalesce(public._session_started(), '-infinity'::timestamptz) < l.sessions_after)))
$$;
revoke execute on function public.session_is_restricted() from public, anon;
grant execute on function public.session_is_restricted() to authenticated, service_role;

-- What the app should show the signed-in person; the rules themselves are enforced below.
create or replace function public.my_sign_in_state()
returns text language sql stable security definer set search_path = public
as $$
  select coalesce((
    select case
      when l.sessions_after is not null
           and coalesce(public._session_started(), '-infinity'::timestamptz) < l.sessions_after then 'session_ended'
      when l.must_change and (l.pin_set_at is null or now() >= l.pin_set_at + interval '24 hours') then 'pin_expired'
      when l.must_change then 'pin_change_required'
      else 'ok' end
    from public.agent_logins l where l.user_id = (select auth.uid())), 'ok')
$$;
revoke execute on function public.my_sign_in_state() from public, anon;
grant execute on function public.my_sign_in_state() to authenticated, service_role;

-- A held-back session has no workspace, so every rule built on membership refuses it.
create or replace function public.my_org_id()
returns uuid language sql stable security definer set search_path = public
as $$
  select org_id from public.org_members
  where user_id = auth.uid() and active and not public.session_is_restricted()
$$;
create or replace function public.my_org_role()
returns public.org_role language sql stable security definer set search_path = public
as $$
  select role from public.org_members
  where user_id = auth.uid() and active and not public.session_is_restricted()
$$;

-- Reads: no table or file is visible to a held-back session.
do $$
declare t text;
begin
  foreach t in array array['public.organizations', 'public.org_members', 'public.leads', 'public.lead_activities',
    'public.lead_events', 'public.calls', 'public.call_signals', 'public.staff_emails', 'public.user_roles',
    'public.agent_logins', 'public.agent_login_events', 'storage.objects'] loop
    execute format('create policy "Held back until the starting PIN is changed" on %s as restrictive for all to authenticated using (not (select public.session_is_restricted()))', t);
  end loop;
end $$;

-- Writes: also refused inside the database functions, which do not go through the policies above.
create or replace function public.refuse_restricted_session()
returns trigger language plpgsql set search_path = public
as $$
begin
  if public.session_is_restricted() then
    raise exception 'pin_change_required' using errcode = '42501';
  end if;
  return null;
end $$;
revoke execute on function public.refuse_restricted_session() from public, anon;
do $$
declare t text;
begin
  foreach t in array array['organizations', 'org_members', 'leads', 'lead_activities', 'lead_events', 'calls',
    'call_signals', 'staff_emails', 'user_roles'] loop
    execute format('create trigger refuse_restricted_session before insert or update or delete on public.%I for each statement execute function public.refuse_restricted_session()', t);
  end loop;
end $$;

-- A manager sets or resets the sign-in ID and starting PIN of an agent in their own workspace only.
create or replace function public.agent_login_provision(p_user_id uuid, p_login_id text, p_pin text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_org uuid;
  v_role public.org_role;
  v_target public.org_role;
  v_login text := lower(btrim(coalesce(p_login_id, '')));
  v_existing boolean;
begin
  select org_id, role into v_org, v_role from public.org_members where user_id = auth.uid() and active;
  if v_org is null or public.session_is_restricted() then raise exception 'not_a_member'; end if;
  if v_role <> 'manager' then raise exception 'manager_only'; end if;
  if p_user_id is null or p_user_id = auth.uid() then raise exception 'agent_only'; end if;
  select role into v_target from public.org_members
  where org_id = v_org and user_id = p_user_id and active;
  if not found then raise exception 'invalid_member'; end if;
  if v_target <> 'agent'
     or exists (select 1 from public.user_roles where user_id = p_user_id and role = 'admin') then
    raise exception 'agent_only';
  end if;
  if v_login !~ '^[a-z0-9]{4,12}$' then raise exception 'invalid_login_id'; end if;
  if not public.pin_is_acceptable(p_pin) then raise exception 'weak_pin'; end if;
  if exists (select 1 from public.agent_logins where login_id = v_login and user_id <> p_user_id) then
    raise exception 'login_id_taken';
  end if;
  select exists (select 1 from public.agent_logins where user_id = p_user_id) into v_existing;
  insert into public.agent_logins (user_id, org_id, login_id, pin_hash, set_by, sessions_after)
  values (p_user_id, v_org, v_login, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), auth.uid(), now())
  on conflict (user_id) do update
  set org_id = excluded.org_id, login_id = excluded.login_id, pin_hash = excluded.pin_hash,
      must_change = true, failed_attempts = 0, locked_until = null, pin_set_at = now(),
      set_by = excluded.set_by, sessions_after = now();
  insert into public.agent_login_events (org_id, user_id, actor_id, kind)
  values (v_org, p_user_id, auth.uid(), case when v_existing then 'pin_reset' else 'provisioned' end);
end $$;

-- The person changes their own PIN with the current one; the only thing a held-back session may do.
create or replace function public.agent_login_change_pin(p_current text, p_new text)
returns text language plpgsql security definer set search_path = public
as $$
declare
  v public.agent_logins;
begin
  select * into v from public.agent_logins where user_id = auth.uid() for update;
  if not found then raise exception 'no_login_id'; end if;
  if v.sessions_after is not null
     and coalesce(public._session_started(), '-infinity'::timestamptz) < v.sessions_after then
    raise exception 'session_ended';
  end if;
  if v.locked_until is not null and v.locked_until > now() then return 'locked'; end if;
  if v.must_change and (v.pin_set_at is null or now() >= v.pin_set_at + interval '24 hours') then
    return 'expired';
  end if;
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

-- Sign-in check: agents only, and a starting PIN stops working 24 hours after it was set.
create or replace function public.pin_login_verify(p_login_id text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v public.agent_logins;
  v_locked timestamptz;
begin
  select l.* into v
  from public.agent_logins l
  join public.org_members m on m.org_id = l.org_id and m.user_id = l.user_id and m.active and m.role = 'agent'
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
    if v.must_change and (v.pin_set_at is null or now() >= v.pin_set_at + interval '24 hours') then
      insert into public.agent_login_events (org_id, user_id, actor_id, kind)
      values (v.org_id, v.user_id, null, 'pin_expired');
      return jsonb_build_object('ok', false, 'code', 'expired');
    end if;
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