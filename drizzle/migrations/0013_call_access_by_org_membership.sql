-- P0-A: calls, call recordings and call signals follow active organization membership.
-- Authority is the caller's own active org_members row. The older global 'admin' role and the
-- team email list no longer open the call log by themselves, and no role is derived from them.

alter table public.calls add column org_id uuid references public.organizations(id);
comment on column public.calls.org_id is
  'Workspace the call belongs to; set by the database from the author''s membership, never by the browser.';

-- Existing calls go to the workspace their author belongs to (one membership per account).
-- A call whose author has no membership keeps no workspace and is visible to nobody.
update public.calls c set org_id = m.org_id
from public.org_members m
where m.user_id = c.user_id and c.org_id is null;

create index calls_org_id_called_at_idx on public.calls (org_id, called_at desc);

-- The account itself must be real: not anonymous, not banned, and either an employee ID + PIN
-- account or one whose own email is confirmed and reported as verified by its sign-in provider.
create or replace function public._call_identity_proven()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and coalesce(u.is_anonymous, false) = false
      and (u.banned_until is null or u.banned_until < now())
      and (exists (select 1 from public.agent_logins l where l.user_id = u.id)
           or (u.email_confirmed_at is not null
               and exists (
                 select 1 from auth.identities i
                 where i.user_id = u.id
                   and lower(coalesce(i.identity_data ->> 'email', '')) = lower(u.email)
                   and i.identity_data ->> 'email_verified' = 'true'))))
$$;
revoke execute on function public._call_identity_proven() from public, anon, authenticated;

-- The caller's workspace for call data: active member, proven account, session not held back.
create or replace function public.my_call_org()
returns uuid language sql stable security definer set search_path = public
as $$
  select m.org_id from public.org_members m
  where m.user_id = (select auth.uid()) and m.active
    and not public.session_is_restricted() and public._call_identity_proven()
$$;
revoke execute on function public.my_call_org() from public, anon;
grant execute on function public.my_call_org() to authenticated, service_role;

-- The same, but only when the caller is a manager there; the role is read from membership.
create or replace function public.my_call_managed_org()
returns uuid language sql stable security definer set search_path = public
as $$
  select m.org_id from public.org_members m
  where m.user_id = (select auth.uid()) and m.active and m.role = 'manager'
    and not public.session_is_restricted() and public._call_identity_proven()
$$;
revoke execute on function public.my_call_managed_org() from public, anon;
grant execute on function public.my_call_managed_org() to authenticated, service_role;

-- What the app shows; the rules themselves are the policies below.
create or replace function public.call_access()
returns text language sql stable security definer set search_path = public
as $$
  select case when public.my_call_managed_org() is not null then 'manager'
              when public.my_call_org() is not null then 'member'
              else 'none' end
$$;
revoke execute on function public.call_access() from public, anon;
grant execute on function public.call_access() to authenticated, service_role;

-- The workspace on a call comes from the signed-in person's membership and never changes afterwards.
create or replace function public.set_call_org()
returns trigger language plpgsql set search_path = public
as $$
begin
  if (select auth.uid()) is null then
    if tg_op = 'INSERT' and new.org_id is null then
      select m.org_id into new.org_id from public.org_members m where m.user_id = new.user_id;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.org_id := old.org_id;
    new.user_id := old.user_id;
  else
    new.org_id := public.my_call_org();
  end if;
  return new;
end $$;
revoke execute on function public.set_call_org() from public, anon;

create trigger calls_set_org
before insert or update on public.calls
for each row execute function public.set_call_org();

-- The name on a call is the member's workspace name first, then the account's.
create or replace function public.set_call_staff_name()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.staff_name := coalesce(
    (select nullif(btrim(m.display_name), '') from public.org_members m where m.user_id = (select auth.uid())),
    nullif(auth.jwt() -> 'user_metadata' ->> 'full_name', ''),
    nullif(auth.jwt() ->> 'email', ''),
    new.staff_name
  );
  return new;
end;
$$;

-- Calls: an agent reaches their own, a manager their own workspace's.
drop policy "Team members can read all calls" on public.calls;
drop policy "Team members can add their own calls" on public.calls;
drop policy "Team members can edit their own calls" on public.calls;
drop policy "Owners and managers can delete calls" on public.calls;

create policy "Members read their own calls, managers their workspace's"
on public.calls for select to authenticated
using (
  (user_id = (select auth.uid()) and org_id = (select public.my_call_org()))
  or org_id = (select public.my_call_managed_org())
);

create policy "Members add their own calls in their workspace"
on public.calls for insert to authenticated
with check (user_id = (select auth.uid()) and org_id = (select public.my_call_org()));

create policy "Members edit their own calls in their workspace"
on public.calls for update to authenticated
using (user_id = (select auth.uid()) and org_id = (select public.my_call_org()))
with check (user_id = (select auth.uid()) and org_id = (select public.my_call_org()));

create policy "Members delete their own calls, managers their workspace's"
on public.calls for delete to authenticated
using (
  (user_id = (select auth.uid()) and org_id = (select public.my_call_org()))
  or org_id = (select public.my_call_managed_org())
);

-- Call signals: an agent sees their own, a manager their workspace's.
drop policy "Members can see their organization's call signals" on public.call_signals;

create policy "Members see their own call signal, managers their workspace's"
on public.call_signals for select to authenticated
using (
  (user_id = (select auth.uid()) and org_id = (select public.my_call_org()))
  or org_id = (select public.my_call_managed_org())
);

create or replace function public.call_signal_report(p_state text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_org uuid := public.my_call_org();
begin
  if v_org is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if p_state not in ('on_call', 'idle') then raise exception 'invalid_signal'; end if;
  insert into public.call_signals (user_id, org_id, state) values (auth.uid(), v_org, p_state)
  on conflict (user_id) do update
  set org_id = excluded.org_id, state = excluded.state, reported_at = now();
end $$;
revoke execute on function public.call_signal_report(text) from public, anon;
grant execute on function public.call_signal_report(text) to authenticated;

-- Recordings: files live under <author>/…; a manager reaches the folders of their own workspace's people.
drop policy "Team members can open call recordings" on storage.objects;
drop policy "Team members can attach recordings in their own folder" on storage.objects;
drop policy "Owners and managers can remove call recordings" on storage.objects;

create policy "Members open their own recordings, managers their workspace's"
on storage.objects for select to authenticated
using (
  bucket_id = 'call-recordings'
  and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.my_call_org()) is not null)
    or (storage.foldername(name))[1] in (
      select m.user_id::text from public.org_members m
      where m.org_id = (select public.my_call_managed_org()))
  )
);

create policy "Members attach recordings in their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'call-recordings'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.my_call_org()) is not null
);

create policy "Members remove their own recordings, managers their workspace's"
on storage.objects for delete to authenticated
using (
  bucket_id = 'call-recordings'
  and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.my_call_org()) is not null)
    or (storage.foldername(name))[1] in (
      select m.user_id::text from public.org_members m
      where m.org_id = (select public.my_call_managed_org()))
  )
);