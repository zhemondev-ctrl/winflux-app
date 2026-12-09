-- Example data for drafts only. Every person, company, phone number and lead here is invented.
-- All accounts share the throwaway password: draft-fixture-Pass1!
-- The first account (manager@example.com) is the one draft previews sign in as.

-- Accounts -----------------------------------------------------------------------------------
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
SELECT '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
       extensions.crypt('draft-fixture-Pass1!', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', u.name, 'name', u.name),
       now() - interval '30 days' + (u.n || ' minutes')::interval, now(), '', '', '', ''
FROM (VALUES
  (1,  'a0000000-0000-4000-8000-000000000001', 'manager@example.com',        'Nadia Rahman (example)'),
  (2,  'a0000000-0000-4000-8000-000000000002', 'agent.rima@example.com',     'Rima Akter (example)'),
  (3,  'a0000000-0000-4000-8000-000000000003', 'agent.tanvir@example.com',   'Tanvir Hasan (example)'),
  (4,  'a0000000-0000-4000-8000-000000000004', 'former.agent@example.com',   'Former Agent (example)'),
  (5,  'b0000000-0000-4000-8000-000000000001', 'test.manager.a@example.com', 'Test Manager A'),
  (6,  'b0000000-0000-4000-8000-000000000002', 'test.agent.a1@example.com',  'Test Agent A1'),
  (7,  'b0000000-0000-4000-8000-000000000003', 'test.agent.a2@example.com',  'Test Agent A2'),
  (8,  'b0000000-0000-4000-8000-000000000004', 'test.inactive.a@example.com','Test Inactive A'),
  (9,  'c0000000-0000-4000-8000-000000000001', 'test.manager.b@example.com', 'Test Manager B'),
  (10, 'c0000000-0000-4000-8000-000000000002', 'test.agent.b@example.com',   'Test Agent B'),
  (11, 'd0000000-0000-4000-8000-000000000001', 'test.outsider@example.com',  'Test Outsider'),
  (12, 'b0000000-0000-4000-8000-000000000005', 'test.temppin.a@example.com', 'Test Temp PIN A')
) AS u(n, id, email, name);

INSERT INTO auth.identities (id, user_id, provider, provider_id, identity_data, created_at, updated_at)
SELECT gen_random_uuid(), id, 'email', id::text,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), now(), now()
FROM auth.users WHERE id::text ~ '^[abcd]0000000-0000-4000-8000-';

-- Existing call log and team list (unchanged features) -----------------------------------------
INSERT INTO public.user_roles (user_id, role) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'admin');
INSERT INTO public.staff_emails (email, added_by) VALUES
  ('agent.rima@example.com',   'a0000000-0000-4000-8000-000000000001'),
  ('agent.tanvir@example.com', 'a0000000-0000-4000-8000-000000000001');

-- Organizations and members ---------------------------------------------------------------------
INSERT INTO public.organizations (id, name) VALUES
  ('e0000000-0000-4000-8000-00000000000a', 'Example Trading Co. (demo)'),
  ('e0000000-0000-4000-8000-00000000000b', 'Test Org A'),
  ('e0000000-0000-4000-8000-00000000000c', 'Test Org B');

INSERT INTO public.org_members (org_id, user_id, role, display_name, active) VALUES
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'manager', 'Nadia Rahman (example)', true),
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000002', 'agent',   'Rima Akter (example)',   true),
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000003', 'agent',   'Tanvir Hasan (example)', true),
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000004', 'agent',   'Former Agent (example)', false),
  ('e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000001', 'manager', 'Test Manager A',  true),
  ('e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000002', 'agent',   'Test Agent A1',   true),
  ('e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000003', 'agent',   'Test Agent A2',   true),
  ('e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000004', 'agent',   'Test Inactive A', false),
  ('e0000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-000000000001', 'manager', 'Test Manager B',  true),
  ('e0000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-000000000002', 'agent',   'Test Agent B',    true),
  ('e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000005', 'agent',   'Test Temp PIN A', true);

-- Calls: each belongs to the workspace of the person who added it --------------------------------
INSERT INTO public.calls (org_id, user_id, staff_name, phone_number, contact_name, direction, called_at, duration_seconds, notes) VALUES
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'Nadia Rahman (example)', '+880 1700-000001', 'Example Traders',  'outgoing', now() - interval '2 days',  312, 'Confirmed the delivery window.'),
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000002', 'Rima Akter (example)',   '+880 1700-000002', 'Sample Garments',  'incoming', now() - interval '5 hours', 184, 'Asked about the renewal invoice.'),
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000003', 'Tanvir Hasan (example)', '+880 1700-000003', 'Demo Electronics', 'missed',   now() - interval '9 days',  0,   'Left a callback request.');

-- Two-workspace call fixtures for the access tests (src/test/call-access.db.test.ts)
INSERT INTO public.calls (id, org_id, user_id, staff_name, phone_number, contact_name, direction, called_at, duration_seconds, notes) VALUES
  ('90000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000001', 'Test Manager A',  '+880 1700-000011', 'Fixture A-M',  'outgoing', now() - interval '1 day',   60, 'Fixture call by manager A.'),
  ('90000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000002', 'Test Agent A1',   '+880 1700-000012', 'Fixture A-1',  'outgoing', now() - interval '2 hours', 90, 'Fixture call by agent A1.'),
  ('90000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000003', 'Test Agent A2',   '+880 1700-000013', 'Fixture A-2',  'incoming', now() - interval '3 hours', 45, 'Fixture call by agent A2.'),
  ('90000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000004', 'Test Inactive A', '+880 1700-000014', 'Fixture A-X',  'missed',   now() - interval '40 days', 0,  'Fixture call by a member who has since been switched off.'),
  ('90000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000005', 'Test Temp PIN A', '+880 1700-000015', 'Fixture A-T',  'outgoing', now() - interval '4 hours', 30, 'Fixture call by the starting-PIN fixture.'),
  ('90000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-000000000002', 'Test Agent B',    '+880 1700-000016', 'Fixture B-1',  'outgoing', now() - interval '5 hours', 75, 'Fixture call by agent B.');

-- Example leads for the demo organization ---------------------------------------------------------
INSERT INTO public.leads (id, org_id, full_name, phone_e164, phone_entered, email, source, notes, stage, assigned_to, next_follow_up_at, created_by) VALUES
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead One',   '+8801700000101', '01700-000101',     'lead.one@example.com', 'Referral',  'Wants a quote for 200 units.', 'new',       NULL,                                   NULL,                        'a0000000-0000-4000-8000-000000000001'),
  ('f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead Two',   '+8801700000102', '+880 1700 000102', '',                     'Facebook',  '',                             'contacted', 'a0000000-0000-4000-8000-000000000002', now() - interval '1 day',    'a0000000-0000-4000-8000-000000000001'),
  ('f0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead Three', '+8801700000103', '01700000103',      '',                     'Walk-in',   'Prefers calls after 5pm.',     'qualified', 'a0000000-0000-4000-8000-000000000002', now() + interval '3 hours',  'a0000000-0000-4000-8000-000000000001'),
  ('f0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead Four',  '+8801700000104', '01700000104',      '',                     'Website',   '',                             'proposal',  'a0000000-0000-4000-8000-000000000003', now() + interval '3 days',   'a0000000-0000-4000-8000-000000000001'),
  ('f0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead Five',  '+14155550101',   '+1 415 555 0101',  'lead.five@example.com','Exhibition','International buyer.',         'contacted', 'a0000000-0000-4000-8000-000000000003', NULL,                        'a0000000-0000-4000-8000-000000000003'),
  ('f0000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead Six',   '+8801700000106', '01700000106',      '',                     'Referral',  '',                             'won',       'a0000000-0000-4000-8000-000000000002', NULL,                        'a0000000-0000-4000-8000-000000000001'),
  ('f0000000-0000-4000-8000-000000000007', 'e0000000-0000-4000-8000-00000000000a', 'Example Lead Seven', '+447700900101',  '+44 7700 900101',  '',                     'Website',   'Chose another supplier.',      'lost',      'a0000000-0000-4000-8000-000000000003', NULL,                        'a0000000-0000-4000-8000-000000000001');

INSERT INTO public.lead_events (org_id, lead_id, actor_id, kind, to_value)
SELECT org_id, id, created_by, 'created', phone_e164 FROM public.leads ORDER BY id;
INSERT INTO public.lead_events (org_id, lead_id, actor_id, kind, to_value)
SELECT org_id, id, 'a0000000-0000-4000-8000-000000000001', 'assigned', assigned_to::text
FROM public.leads WHERE assigned_to IS NOT NULL ORDER BY id;

-- Sign-in IDs for the phone app's tests (invented people; PINs are throwaway) --------------------
-- rima01 / 481516 and tanvir01 / 271828 (demo organization), testb1 / 314159 (Test Org B) are ready to use.
-- testnew / 602214 still has its starting PIN, so it may only change that PIN.
INSERT INTO public.agent_logins (user_id, org_id, login_id, pin_hash, must_change, set_by) VALUES
  ('a0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-00000000000a', 'rima01',   extensions.crypt('481516', extensions.gen_salt('bf', 10)), false, 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-00000000000a', 'tanvir01', extensions.crypt('271828', extensions.gen_salt('bf', 10)), false, 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-00000000000c', 'testb1',   extensions.crypt('314159', extensions.gen_salt('bf', 10)), false, 'c0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-00000000000b', 'testnew',  extensions.crypt('602214', extensions.gen_salt('bf', 10)), true,  'b0000000-0000-4000-8000-000000000001');
