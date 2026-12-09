#!/usr/bin/env bash
# Checks who may read the call log on a throwaway local database (never a shared one):
# only managers and people whose team-list email is confirmed and provider-verified.
# Usage: db/test-call-access.sh [path to the migration that defines is_staff]
set -euo pipefail
if [ "$(id -u)" = "0" ]; then exec setpriv --reuid=65534 --regid=65534 --clear-groups bash "$0" "$@"; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
ACCESS="${1:-$(ls "$DIR"/../drizzle/migrations/0011_*.sql)}"
PG="$(mktemp -d /tmp/pgcheck.XXXXXX)"
trap 'pg_ctl -D "$PG/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$PG"' EXIT
initdb -D "$PG/data" -U postgres -A trust >/dev/null
pg_ctl -D "$PG/data" -o "-k $PG -c listen_addresses=''" -w start >/dev/null
run() { psql -h "$PG" -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }

run <<'SQL'
create role anon; create role authenticated; create role service_role;
create schema auth;
grant usage on schema auth, public to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, is_anonymous boolean default false, banned_until timestamptz);
create table auth.identities (user_id uuid, provider text, identity_data jsonb);
create type public.app_role as enum ('admin', 'user');
create table public.user_roles (user_id uuid, role public.app_role);
create table public.staff_emails (email text primary key);
create table public.calls (id int primary key, user_id uuid, phone_number text);
grant select on public.calls, public.staff_emails to authenticated, anon;
alter table public.calls enable row level security;
alter table public.staff_emails enable row level security;
create function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select _user_id is not null and _user_id = (select auth.uid())
    and exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
SQL
run -f "$ACCESS"
run <<'SQL'
create policy "Team members can read all calls" on public.calls for select to authenticated using ((select public.is_staff()));
create policy "Team members can see the team list" on public.staff_emails for select to authenticated using ((select public.is_staff()));
insert into public.staff_emails values ('rima@team.example');
insert into public.calls values (1, null, '+8801700000000');
-- 1 manager, 2 real team member, 3 claims the listed address unverified (provider says false),
-- 4 server-made account "confirmed" with the listed address but no verified identity,
-- 5 verified identity for the listed address but the account email is another one,
-- 6 verified but not on the list, 7 listed and verified but banned
insert into auth.users (id, email, email_confirmed_at, banned_until) values
  ('00000000-0000-4000-8000-000000000001', 'boss@x.example', now(), null),
  ('00000000-0000-4000-8000-000000000002', 'Rima@Team.example', now(), null),
  ('00000000-0000-4000-8000-000000000003', 'rima@team.example', null, null),
  ('00000000-0000-4000-8000-000000000004', 'rima@team.example', now(), null),
  ('00000000-0000-4000-8000-000000000005', 'other@x.example', now(), null),
  ('00000000-0000-4000-8000-000000000006', 'stranger@x.example', now(), null),
  ('00000000-0000-4000-8000-000000000007', 'rima@team.example', now(), now() + interval '1 day');
insert into auth.identities values
  ('00000000-0000-4000-8000-000000000001', 'google', '{"email":"boss@x.example","email_verified":true}'),
  ('00000000-0000-4000-8000-000000000002', 'google', '{"email":"rima@team.example","email_verified":true}'),
  ('00000000-0000-4000-8000-000000000003', 'lovable', '{"email":"rima@team.example","email_verified":false}'),
  ('00000000-0000-4000-8000-000000000004', 'email', '{"email":"rima@team.example","email_verified":false}'),
  ('00000000-0000-4000-8000-000000000005', 'lovable', '{"email":"rima@team.example","email_verified":true}'),
  ('00000000-0000-4000-8000-000000000006', 'google', '{"email":"stranger@x.example","email_verified":true}'),
  ('00000000-0000-4000-8000-000000000007', 'google', '{"email":"rima@team.example","email_verified":true}');
insert into public.user_roles values ('00000000-0000-4000-8000-000000000001', 'admin');
create function public.t_check(n int, expected int, label text) returns void language plpgsql as $$
declare seen int; staff int;
begin
  perform set_config('test.uid', '00000000-0000-4000-8000-00000000000' || n, true);
  -- a forged session email must not matter either
  perform set_config('request.jwt.claims', '{"email":"rima@team.example"}', true);
  set local role authenticated;
  select count(*) into seen from public.calls;
  select count(*) into staff from public.staff_emails;
  reset role;
  if seen <> expected or staff <> expected then raise exception 'CHECK FAILED: %: saw % calls, % team emails, expected %', label, seen, staff, expected; end if;
  raise notice 'ok   % sees % call(s)', label, seen;
end $$;
grant execute on function public.t_check(int, int, text) to authenticated;
select public.t_check(1, 1, 'manager');
select public.t_check(2, 1, 'verified team member');
select public.t_check(3, 0, 'unverified claim of a listed address');
select public.t_check(4, 0, 'server-made account with a listed address');
select public.t_check(5, 0, 'verified identity that is not the account email');
select public.t_check(6, 0, 'verified stranger not on the list');
select public.t_check(7, 0, 'banned team member');
set role anon;
do $$ begin
  begin perform public.is_staff(); raise exception 'CHECK FAILED: anon could call is_staff';
  exception when insufficient_privilege then raise notice 'ok   signed-out visitors cannot ask'; end;
  if (select count(*) from public.calls) <> 0 then raise exception 'CHECK FAILED: anon saw calls'; end if;
  raise notice 'ok   signed-out visitors see 0 calls';
end $$;
reset role;
SQL
echo "ALL CHECKS PASSED"
