#!/usr/bin/env bash
# Runs 0006_agent_identity.sql against a throwaway local database (never a shared one) with
# minimal stand-ins for the tables and helpers it builds on, then checks the sign-in rules.
set -euo pipefail
# PostgreSQL refuses to run as root, so hand over to an unprivileged account when needed.
if [ "$(id -u)" = "0" ]; then exec setpriv --reuid=65534 --regid=65534 --clear-groups bash "$0" "$@"; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
PG="$(mktemp -d /tmp/pgcheck.XXXXXX)"
trap 'pg_ctl -D "$PG/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$PG"' EXIT
initdb -D "$PG/data" -U postgres -A trust >/dev/null
pg_ctl -D "$PG/data" -o "-k $PG -c listen_addresses=''" -w start >/dev/null
run() { psql -h "$PG" -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }

run <<'SQL'
create role anon; create role authenticated; create role service_role;
create schema auth; create schema extensions; create schema storage;
grant usage on schema auth, extensions, storage, public to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create policy "Users can view their own files" on storage.objects for select to authenticated using (true);
grant select on storage.objects to authenticated;
create type public.org_role as enum ('manager', 'agent');
create table public.organizations (id uuid primary key, name text not null);
create table public.org_members (org_id uuid not null references public.organizations (id), user_id uuid not null, role public.org_role not null default 'agent', display_name text not null, active boolean not null default true, unique (org_id, user_id));
grant select on public.org_members to authenticated;
create function public.my_org_id() returns uuid language sql stable security definer set search_path = public as $$ select org_id from public.org_members where user_id = auth.uid() and active $$;
create function public.my_org_role() returns public.org_role language sql stable security definer set search_path = public as $$ select role from public.org_members where user_id = auth.uid() and active $$;
insert into public.organizations values ('a0000000-0000-4000-8000-000000000001', 'Org A'), ('b0000000-0000-4000-8000-000000000001', 'Org B');
insert into public.org_members (org_id, user_id, role, display_name, active) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000aa', 'manager', 'Manager A', true),
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000a1', 'agent', 'Agent A1', true),
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000a2', 'agent', 'Agent A2', true),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-0000000000b1', 'agent', 'Agent B1', true);
SQL
run -f "$DIR/0006_agent_identity.sql"

run <<'SQL'
\set mgr 'a0000000-0000-4000-8000-0000000000aa'
\set a1 'a0000000-0000-4000-8000-0000000000a1'
\set a2 'a0000000-0000-4000-8000-0000000000a2'
\set b1 'b0000000-0000-4000-8000-0000000000b1'
create function pg_temp.refused(q text, expected text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'CHECK FAILED: % was allowed', q;
exception when others then
  if sqlerrm like 'CHECK FAILED%' then raise; end if;
  if sqlerrm not like '%' || expected || '%' then raise exception 'CHECK FAILED: % gave "%", expected "%"', q, sqlerrm, expected; end if;
end $$;
create function pg_temp.is(actual text, expected text, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'CHECK FAILED: %: got %, expected %', label, actual, expected; end if;
  raise notice 'ok   %', label;
end $$;
grant usage on schema pg_temp to authenticated, service_role;

-- Role-based access, as the signed-in roles.
set role authenticated;
set test.uid = :'a1';
select pg_temp.refused(format('select public.agent_login_provision(%L, %L, %L)', :'a2', 'a2id', '482915'), 'manager_only');
select pg_temp.refused('select * from public.agent_logins', 'permission denied');
select pg_temp.refused(format('select public.pin_login_verify(%L, %L)', 'a1id', '482915'), 'permission denied');
select pg_temp.refused(format('select public._agent_login_fail(%L)', :'a2'), 'permission denied');
set test.uid = :'mgr';
select pg_temp.refused(format('select public.agent_login_provision(%L, %L, %L)', :'b1', 'b1id', '482915'), 'invalid_member');
select pg_temp.refused(format('select public.agent_login_provision(%L, %L, %L)', :'a1', 'a1id', '111111'), 'weak_pin');
select pg_temp.refused(format('select public.agent_login_provision(%L, %L, %L)', :'a1', 'x', '482915'), 'invalid_login_id');
select public.agent_login_provision(:'a1', 'A1ID', '482915');
select pg_temp.refused(format('select public.agent_login_provision(%L, %L, %L)', :'a2', 'a1id', '482915'), 'login_id_taken');
select pg_temp.is((select count(*)::text from public.agent_login_overview()), '1', 'manager sees the organization''s IDs');
set test.uid = :'a2';
select pg_temp.is((select count(*)::text from public.agent_login_overview()), '0', 'an agent does not see another agent''s ID');
select pg_temp.is((select count(*)::text from public.agent_login_events), '0', 'an agent cannot read sign-in history');
reset role;
select pg_temp.is((select (pin_hash <> '482915' and pin_hash like '$2%')::text from public.agent_logins), 'true', 'the PIN is stored hashed');

-- Sign-in check and lockout, as the sign-in server.
set role service_role;
select pg_temp.is(public.pin_login_verify('nobody', '482915') ->> 'code', 'invalid', 'unknown ID is refused');
select pg_temp.is(public.pin_login_verify(' A1id ', '482915') ->> 'ok', 'true', 'right PIN is accepted (ID is case-insensitive)');
select pg_temp.is(public.pin_login_verify('a1id', '482915') ->> 'must_change', 'true', 'a PIN set by the manager must be changed');
select pg_temp.is(public.pin_login_verify('a1id', '000001') ->> 'code', 'invalid', 'wrong PIN 1 refused');
select pg_temp.is(public.pin_login_verify('a1id', '000002') ->> 'code', 'invalid', 'wrong PIN 2 refused');
select pg_temp.is(public.pin_login_verify('a1id', '000003') ->> 'code', 'invalid', 'wrong PIN 3 refused');
select pg_temp.is(public.pin_login_verify('a1id', '000004') ->> 'code', 'invalid', 'wrong PIN 4 refused');
select pg_temp.is(public.pin_login_verify('a1id', '000005') ->> 'code', 'locked', 'wrong PIN 5 locks the ID');
select pg_temp.is(public.pin_login_verify('a1id', '482915') ->> 'code', 'locked', 'the right PIN is refused while locked');
reset role;
update public.agent_logins set locked_until = now() - interval '1 second';
set role service_role;
select pg_temp.is(public.pin_login_verify('a1id', '482915') ->> 'ok', 'true', 'the right PIN works again after the lock ends');
select pg_temp.is(public.pin_login_verify('a1id', '000001') ->> 'code', 'invalid', 'the count started again after a success');
reset role;

-- Changing the PIN, a manager reset, and a deactivated member.
set role authenticated;
set test.uid = :'a1';
select pg_temp.is(public.agent_login_change_pin('999999', '735102'), 'invalid', 'changing with a wrong current PIN is refused');
select pg_temp.refused(format('select public.agent_login_change_pin(%L, %L)', '482915', '123456'), 'weak_pin');
select pg_temp.is(public.agent_login_change_pin('482915', '735102'), 'ok', 'changing with the right current PIN works');
set test.uid = :'a2';
select pg_temp.refused(format('select public.agent_login_change_pin(%L, %L)', '735102', '864209'), 'no_login_id');
reset role; set role service_role;
select pg_temp.is(public.pin_login_verify('a1id', '482915') ->> 'code', 'invalid', 'the old PIN no longer works');
select pg_temp.is(public.pin_login_verify('a1id', '735102') ->> 'must_change', 'false', 'the new PIN works and needs no further change');
reset role; set role authenticated; set test.uid = :'mgr';
select public.agent_login_provision(:'a1', 'a1id', '590317');
select pg_temp.is((select string_agg(kind, ',' order by id) from public.agent_login_events where kind in ('provisioned', 'pin_changed', 'pin_reset', 'locked')), 'provisioned,locked,pin_changed,pin_reset', 'history records provision, lockout, change and reset');
reset role;
update public.org_members set active = false where user_id = :'a1';
set role service_role;
select pg_temp.is(public.pin_login_verify('a1id', '590317') ->> 'code', 'invalid', 'a deactivated member cannot sign in');
reset role;

-- Call signals: only through the function, for oneself, with the server's time.
set role authenticated; set test.uid = :'a2';
select pg_temp.refused(format('insert into public.call_signals (user_id, org_id, state) values (%L, %L, %L)', :'a2', 'a0000000-0000-4000-8000-000000000001', 'on_call'), 'permission denied');
select public.call_signal_report('on_call');
select pg_temp.is((select state || ':' || (reported_at > now() - interval '5 seconds')::text from public.call_signals where user_id = :'a2'), 'on_call:true', 'a call signal carries its author and the server time');
set test.uid = :'b1';
select pg_temp.is((select count(*)::text from public.call_signals), '0', 'another organization cannot see the signal');

-- Team photos: teammates' profile photo yes, their other files no, other organizations no.
reset role;
insert into storage.objects values ('user-files', :'a2' || '/profile/avatar'), ('user-files', :'a2' || '/171-contract.pdf');
set role authenticated; set test.uid = :'mgr';
select pg_temp.is((select string_agg(name, ',') from storage.objects), :'a2' || '/profile/avatar', 'a teammate sees the photo but not other files');
set test.uid = :'b1';
select pg_temp.is((select count(*)::text from storage.objects), '0', 'another organization sees neither');
SQL
echo "ALL CHECKS PASSED"
