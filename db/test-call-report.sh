#!/usr/bin/env bash
# Runs the lead migrations up to the quick after-call report against a throwaway local database
# (never a shared one) and checks the report rules as signed-in agents and a manager.
# Usage: db/test-call-report.sh [path to the call-report migration]
set -euo pipefail
if [ "$(id -u)" = "0" ]; then exec setpriv --reuid=65534 --regid=65534 --clear-groups bash "$0" "$@"; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
M="$DIR/../drizzle/migrations"
REPORT="${1:-$(ls "$M"/0007_*.sql)}"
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
for f in 0003_leadhub_phase1 0004_leadhub_explicit_privileges 0005_next_action_engine 0006_agent_identity; do run -f "$M/$f.sql"; done
run -f "$REPORT"
run -f "$M/0008_team_members.sql"

run <<'SQL'
\set mgr 'a0000000-0000-4000-8000-0000000000aa'
\set a1 'a0000000-0000-4000-8000-0000000000a1'
\set a2 'a0000000-0000-4000-8000-0000000000a2'
\set org 'a0000000-0000-4000-8000-000000000001'
insert into public.organizations (id, name) values (:'org', 'Org A');
insert into public.org_members (org_id, user_id, role, display_name) values
  (:'org', :'mgr', 'manager', 'Manager A'), (:'org', :'a1', 'agent', 'Agent A1'), (:'org', :'a2', 'agent', 'Agent A2');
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
-- report(lead, report id, result, extra named arguments)
create function t.report(lead uuid, rid uuid, result text, extra text default '') returns text language plpgsql as $$
declare v text;
begin
  execute format('select public.lead_report_contact(%L, %L, %L, %L%s)', lead, rid, 'call', result, extra) into v;
  return v;
end $$;
create function t.q(lead uuid, rid uuid, result text, extra text default '') returns text language sql as $$
  select format('select t.report(%L, %L, %L, %L)', lead, rid, result, extra) $$;
\set soon ', p_next_action => ''call_back'', p_next_due_at => now() + interval ''1 day'''

set role authenticated;
set test.uid = :'a1';
select public.lead_create('Lead One', '01711000001') as l1 \gset
select public.lead_create('Lead Two', '01711000002') as l2 \gset
select public.lead_create('Lead Three', '01711000003') as l3 \gset
select public.lead_create('Lead Four', '01711000004') as l4 \gset
select public.lead_create('Lead Five', '01711000005') as l5 \gset

-- Open leads always need a next action and a deadline.
select t.refused(t.q(:'l1', gen_random_uuid(), 'no_answer'), 'next_action_required');
select t.refused(t.q(:'l1', gen_random_uuid(), 'phone_off', ', p_next_action => ''call_back'', p_next_due_at => now() + interval ''15 days'''), 'next_action_required');
select t.refused(t.q(:'l1', gen_random_uuid(), 'connected', :'soon'), 'summary_required');
select t.refused(t.q(:'l1', gen_random_uuid(), 'callback', ', p_summary => ''asked to call later'''), 'next_action_required');
select t.refused(t.q(:'l1', gen_random_uuid(), 'nonsense', :'soon'), 'invalid_activity');
select t.refused(format('select public.lead_report_contact(%L, gen_random_uuid(), %L, %L, p_next_action => %L, p_next_due_at => now() + interval ''1 day'')', :'l1', 'meeting', 'phone_off', 'call_back'), 'invalid_activity');

-- A saved report, and the same report sent again (retry or double tap).
select 'b0000000-0000-4000-8000-000000000001' as r1 \gset
select t.is(t.report(:'l1', :'r1', 'phone_off', :'soon'), 'saved', 'phone off is saved with a next action');
select t.is(t.report(:'l1', :'r1', 'phone_off', :'soon'), 'already_saved', 'the same report sent again is not saved twice');
select t.is((select count(*)::text from public.lead_activities where lead_id = :'l1'), '1', 'only one report exists');
select t.is((select outcome || '/' || result from public.lead_activities where lead_id = :'l1'), 'no_answer/phone_off', 'phone off counts as not reached');
select t.refused(t.q(:'l1', gen_random_uuid(), 'phone_off', :'soon'), 'duplicate_report');
select t.refused(t.q(:'l2', :'r1', 'phone_off', :'soon'), 'invalid_activity');

-- Callback always becomes a "call back" next action at the agreed time.
select t.is(t.report(:'l1', gen_random_uuid(), 'callback', ', p_next_action => ''other'', p_next_due_at => now() + interval ''2 days'''), 'saved', 'callback saved');
select t.is((select next_action || '/' || stage from public.leads where id = :'l1'), 'call_back/new', 'callback sets the call-back next action');

-- Connected: progress is stored separately from the result.
select t.is(t.report(:'l1', gen_random_uuid(), 'connected', ', p_progressed => true, p_summary => ''wants 1400 sft'', p_stage => ''qualified''' || :'soon'), 'saved', 'connected saved');
select t.is((select progressed::text || '/' || outcome from public.lead_activities where lead_id = :'l1' order by id desc limit 1), 'true/spoke', 'progress and reach are recorded');
select t.is((select stage::text from public.leads where id = :'l1'), 'qualified', 'stage moved');

-- Wrong number needs verification; then the lead closes with its reason and no next action.
select t.refused(t.q(:'l2', gen_random_uuid(), 'wrong_number'), 'wrong_number_unverified');
select t.is(t.report(:'l2', gen_random_uuid(), 'wrong_number', ', p_verified => true'), 'saved', 'verified wrong number saved');
select t.is((select stage || '/' || lost_reason || '/' || coalesce(next_follow_up_at::text, 'none') from public.leads where id = :'l2'), 'lost/wrong_number/none', 'wrong number closes the lead');
select t.refused(t.q(:'l2', gen_random_uuid(), 'no_answer', :'soon'), 'lead_closed');

-- Not interested needs a reason (known or unknown).
select t.refused(t.q(:'l3', gen_random_uuid(), 'not_interested'), 'reason_required');
select t.refused(t.q(:'l3', gen_random_uuid(), 'not_interested', ', p_reason => ''other'''), 'summary_required');
select t.is(t.report(:'l3', gen_random_uuid(), 'not_interested', ', p_reason => ''price'''), 'saved', 'not interested saved');
select t.is((select stage || '/' || lost_reason from public.leads where id = :'l3'), 'lost/price', 'not interested closes the lead with its reason');
select t.is(t.report(:'l5', gen_random_uuid(), 'not_interested', ', p_reason => ''unknown'''), 'saved', 'reason unknown is accepted');

-- Do not contact blocks every later report, for agents and managers.
select t.refused(t.q(:'l4', gen_random_uuid(), 'do_not_contact'), 'summary_required');
select 'b0000000-0000-4000-8000-000000000004' as r4 \gset
select t.is(t.report(:'l4', :'r4', 'do_not_contact', ', p_summary => ''asked not to be called'''), 'saved', 'do not contact saved');
select t.is(t.report(:'l4', :'r4', 'do_not_contact', ', p_summary => ''asked not to be called'''), 'already_saved', 'a retry after do-not-contact is still recognised');
select t.is((select stage || '/' || do_not_contact::text || '/' || lost_reason from public.leads where id = :'l4'), 'lost/true/do_not_contact', 'the lead is closed and flagged');
select t.refused(t.q(:'l4', gen_random_uuid(), 'connected', ', p_summary => ''x''' || :'soon'), 'do_not_contact');
select t.refused(format('select public.lead_log_activity(%L, ''call'', ''no_answer'', false, '''', ''new'', ''call_back'', now() + interval ''1 day'')', :'l4'), 'do_not_contact');
select t.refused(format('select public.lead_clear_do_not_contact(%L)', :'l4'), 'manager_only');
set test.uid = :'mgr';
select t.refused(t.q(:'l4', gen_random_uuid(), 'connected', ', p_summary => ''x'', p_stage => ''contacted''' || :'soon'), 'do_not_contact');
select t.refused(format('select public.lead_set_stage(%L, ''new'')', :'l4'), 'do_not_contact');
select public.lead_clear_do_not_contact(:'l4');
select t.is((select do_not_contact::text from public.leads where id = :'l4'), 'false', 'a manager can allow contact again');
select t.is((select string_agg(kind, ',' order by id) from public.lead_events where lead_id = :'l4' and kind like 'do_not%'), 'do_not_contact_set,do_not_contact_cleared', 'both changes are in the history');

-- Roles: another agent cannot report on a lead that is not theirs; only a manager reopens.
set test.uid = :'a2';
select t.refused(t.q(:'l1', gen_random_uuid(), 'no_answer', :'soon'), 'lead_not_found');
set test.uid = :'a1';
select t.refused(t.q(:'l3', gen_random_uuid(), 'connected', ', p_summary => ''called back'', p_stage => ''contacted''' || :'soon'), 'reopen_manager_only');
select t.refused('insert into public.lead_activities (org_id, lead_id, actor_id, channel, outcome) select org_id, id, assigned_to, ''call'', ''spoke'' from public.leads limit 1', 'permission denied');
select t.refused('update public.leads set do_not_contact = false', 'permission denied');
set test.uid = '';
select t.refused(t.q(:'l1', gen_random_uuid(), 'no_answer', :'soon'), 'not_a_member');
reset role;
grant usage on schema t to anon;
set role anon;
select t.refused(format('select public.lead_report_contact(%L, gen_random_uuid(), ''call'', ''no_answer'')', :'l1'), 'permission denied');
reset role;

-- The earlier entry point still works and follows the same rules.
set role authenticated;
set test.uid = :'a1';
select public.lead_log_activity(:'l1', 'message', 'spoke', true, 'sent brochure', 'proposal', 'send_offer', now() + interval '1 day');
select t.is((select result || '/' || stage from public.lead_activities a join public.leads l on l.id = a.lead_id where a.lead_id = :'l1' order by a.id desc limit 1), 'connected/proposal', 'the earlier entry point saves a connected report');
reset role;

-- Team members: only a manager adds or deactivates, inside their own workspace, never themselves.
insert into auth.users values ('c0000000-0000-4000-8000-000000000001'), ('c0000000-0000-4000-8000-000000000002');
set role authenticated;
set test.uid = :'a1';
select t.refused('select public.org_member_add(''c0000000-0000-4000-8000-000000000001'', ''New Agent'')', 'manager_only');
select t.refused(format('select public.org_member_set_active(%L, false)', :'a2'), 'manager_only');
set test.uid = :'mgr';
select t.refused('select public.org_member_add(''c0000000-0000-4000-8000-000000000009'', ''Nobody'')', 'invalid_member');
select t.refused('select public.org_member_add(''c0000000-0000-4000-8000-000000000001'', ''  '')', 'invalid_name');
select t.refused(format('select public.org_member_add(%L, ''Again'')', :'a1'), 'invalid_member');
select public.org_member_add('c0000000-0000-4000-8000-000000000001', ' New Agent ');
select t.is((select role || '/' || display_name || '/' || active::text from public.org_members where user_id = 'c0000000-0000-4000-8000-000000000001'), 'agent/New Agent/true', 'a manager adds an agent to their own workspace');
select t.refused('select public.org_member_add(''c0000000-0000-4000-8000-000000000001'', ''Twice'')', 'already_member');
select t.refused(format('select public.org_member_set_active(%L, false)', :'mgr'), 'cannot_change_self');
select public.org_member_set_active(:'a2', false);
set test.uid = :'a2';
select t.is((select count(*)::text from public.org_members), '0', 'a deactivated member sees nothing');
set test.uid = '';
select t.refused('select public.org_member_add(''c0000000-0000-4000-8000-000000000002'', ''X'')', 'not_a_member');
reset role;
SQL
echo "ALL CHECKS PASSED"
