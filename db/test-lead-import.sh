#!/usr/bin/env bash
# Runs the lead migrations and the CSV import function against a throwaway local database
# (never a shared one) and checks who may import, dedupe, history and assignment.
# Usage: db/test-lead-import.sh [path to the lead-import migration]
set -euo pipefail
if [ "$(id -u)" = "0" ]; then exec setpriv --reuid=65534 --regid=65534 --clear-groups bash "$0" "$@"; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
M="$DIR/../drizzle/migrations"
IMPORT="${1:-$(ls "$M"/*lead_import*.sql)}"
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
create table auth.users (id uuid primary key);
SQL
for f in 0003_leadhub_phase1 0004_leadhub_explicit_privileges 0005_next_action_engine 0006_agent_identity 0007_call_report 0008_team_members; do run -f "$M/$f.sql"; done
# Stand-in for the starting-PIN restriction, switched on with test.restricted.
run -c "create or replace function public.session_is_restricted() returns boolean language sql stable as \$\$ select coalesce(current_setting('test.restricted', true), '') = 'yes' \$\$"
run -f "$IMPORT"

run <<'SQL'
\set mgr 'a0000000-0000-4000-8000-0000000000aa'
\set a1 'a0000000-0000-4000-8000-0000000000a1'
\set a2 'a0000000-0000-4000-8000-0000000000a2'
\set b1 'b0000000-0000-4000-8000-0000000000b1'
\set org 'a0000000-0000-4000-8000-000000000001'
\set orgb 'b0000000-0000-4000-8000-000000000001'
insert into public.organizations (id, name) values (:'org', 'Org A'), (:'orgb', 'Org B');
insert into public.org_members (org_id, user_id, role, display_name) values
  (:'org', :'mgr', 'manager', 'Manager A'), (:'org', :'a1', 'agent', 'Agent A1'), (:'org', :'a2', 'agent', 'Agent A2'),
  (:'orgb', :'b1', 'agent', 'Agent B1');
create schema t; grant usage on schema t to authenticated;
create function t.refused(q text, expected text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'CHECK FAILED: % was allowed', q;
exception when others then
  if sqlerrm like 'CHECK FAILED%' then raise; end if;
  if sqlerrm not like '%' || expected || '%' then raise exception 'CHECK FAILED: % gave "%", expected "%"', q, sqlerrm, expected; end if;
  raise notice 'ok   refused (%): %', expected, left(q, 90);
end $$;
create function t.is(actual text, expected text, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'CHECK FAILED: %: got %, expected %', label, actual, expected; end if;
  raise notice 'ok   %', label;
end $$;
create function t.statuses(j jsonb) returns text language sql as $$
  select string_agg(r ->> 'status', ',' order by n) from jsonb_array_elements(j) with ordinality x(r, n) $$;
\set one '[{"full_name":"X","phone":"01711000099"}]'

select t.is((select has_function_privilege('anon', 'public.lead_import(jsonb)', 'execute'))::text, 'false', 'signed-out callers cannot run the import');
set role authenticated;

set test.uid = '';
select t.refused(format('select public.lead_import(%L)', :'one'), 'not_a_member');
set test.uid = :'a1';
select t.refused(format('select public.lead_import(%L)', :'one'), 'manager_only');
select public.lead_create('Existing', '01711000003') as existing \gset

set test.uid = :'mgr';
select t.refused('select public.lead_import(''[]'')', 'invalid_import');
select t.refused('select public.lead_import(''{"a":1}'')', 'invalid_import');
select t.refused(format('select public.lead_import(%L)', (select jsonb_agg(jsonb_build_object('full_name', 'N', 'phone', '0171200' || lpad(g::text, 4, '0'))) from generate_series(1, 201) g)), 'invalid_import');
select t.refused(format('select public.lead_import(%L)', jsonb_build_array(jsonb_build_object('full_name', 'X', 'phone', '01711000099', 'assignee', :'b1'))), 'invalid_assignee');
select t.refused('select public.lead_import(''[{"full_name":"X","phone":"01711000099","assignee":"nobody"}]'')', 'invalid_assignee');
set test.restricted = 'yes';
select t.refused(format('select public.lead_import(%L)', :'one'), 'pin_change_required');
set test.restricted = '';
select t.is((select count(*)::text from public.leads), '1', 'a refused import adds nothing');

select public.lead_import(jsonb_build_array(
  jsonb_build_object('full_name', ' Rahim ', 'phone', '01711-000001', 'email', 'Rahim@Example.com', 'source', 'Fair', 'notes', 'n', 'assignee', :'a1'),
  jsonb_build_object('full_name', 'Karim', 'phone', '+8801711000002', 'assignee', :'a2'),
  jsonb_build_object('full_name', 'Same as existing', 'phone', '01711000003', 'assignee', :'a1'),
  jsonb_build_object('full_name', 'Same as first', 'phone', '8801711000001'),
  jsonb_build_object('full_name', 'Bad phone', 'phone', '12345'),
  jsonb_build_object('full_name', '', 'phone', '01711000006'),
  jsonb_build_object('full_name', 'Bad email', 'phone', '01711000007', 'email', 'nope'),
  jsonb_build_object('full_name', 'Nobody yet', 'phone', '01711000008', 'assignee', '')
)) as result \gset
select t.is(t.statuses(:'result'), 'created,created,duplicate,duplicate,invalid_phone,invalid,invalid,created', 'each row gets its own answer, in order');
select t.is((select count(*)::text from public.leads), '4', 'only the good rows are added');
select t.is((select full_name || '|' || phone_e164 || '|' || email || '|' || source || '|' || stage::text || '|' || (assigned_to = :'a1')::text || '|' || (created_by = :'mgr')::text from public.leads where phone_e164 = '+8801711000001'),
  'Rahim|+8801711000001|rahim@example.com|Fair|new|true|true', 'an imported lead is stored like a hand-added one');
select t.is((select assigned_to::text from public.leads where phone_e164 = '+8801711000002'), :'a2', 'the second lead goes to the second agent');
select t.is((select coalesce(assigned_to::text, 'none') from public.leads where phone_e164 = '+8801711000008'), 'none', 'a row without an agent stays unassigned');
select t.is((select assigned_to::text from public.leads where id = :'existing'), :'a1', 'an existing lead is left as it was');
select t.is((select string_agg(kind, ',' order by id) from public.lead_events e join public.leads l on l.id = e.lead_id where l.phone_e164 = '+8801711000001'), 'created,assigned', 'history records the import and the assignment');
select t.is((select string_agg(kind, ',' order by id) from public.lead_events e join public.leads l on l.id = e.lead_id where l.phone_e164 = '+8801711000008'), 'created', 'no assignment entry for an unassigned lead');
select t.is(t.statuses(public.lead_import(:'result'::jsonb - 'x' || '[]'::jsonb)), 'invalid_phone,invalid_phone,invalid_phone,invalid_phone,invalid_phone,invalid_phone,invalid_phone,invalid_phone', 'rows without a phone are answered, not added');

set test.uid = :'a1';
select t.is((select count(*)::text from public.leads), '2', 'an agent sees the imported lead assigned to them and their own');
set test.uid = :'a2';
select t.is((select string_agg(full_name, ',') from public.leads), 'Karim', 'the other agent sees only theirs');
set test.uid = :'b1';
select t.is((select count(*)::text from public.leads), '0', 'another organization sees none of them');
reset role;
SQL
echo "ALL CHECKS PASSED"
