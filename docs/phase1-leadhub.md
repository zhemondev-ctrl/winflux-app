# WinFlux CRM — Phase 1 (LeadHub foundation)

Status: built and checked in a draft with its own test database. Not published. Not production-ready.

## What exists

- Shell: bottom bar on phones / side bar on wide screens with Command Center, LeadHub, My Workspace,
  Sales Pipeline, plus the existing Call log, Team and Your files.
- LeadHub: add, edit, search (name / phone / email), filter (stage, assignee for managers).
- Phone numbers are stored in one international form (`+8801XXXXXXXXX` for Bangladesh mobiles typed as
  `01…`, `8801…`, `+880…`, `00880…`; other countries need `+` or `00` and the country code).
- One lead per phone number per organization. The same number may exist in another organization.
- Roles come from `org_members`: `manager` sees every lead of the organization and assigns leads to
  active members; `agent` sees only leads assigned to them (leads an agent adds are assigned to that agent).
- Stage: New → Contacted → Qualified → Proposal → Won / Lost. Anyone who can see a lead can move it;
  only a manager reopens a Won/Lost lead; closing a lead clears its follow-up.
- Every create, edit, assignment, stage change and follow-up change writes a history entry in the same
  transaction. History cannot be changed by anyone.
- No membership (or an inactive one) = no leads, no members, no counts, and every operation is refused.

## Where the rules live

| Rule | Enforced by |
| --- | --- |
| Who sees which lead / member / history row | Row-level security on `organizations`, `org_members`, `leads`, `lead_events` |
| All changes to leads and history | Database functions `lead_create`, `lead_update`, `lead_assign`, `lead_set_stage`, `lead_set_follow_up` (no direct insert/update/delete is granted) |
| Phone form and duplicates | `normalize_phone()` + unique `(org_id, phone_e164)` |
| Assignee is in the same organization | Check in `lead_assign` + foreign key `(org_id, assigned_to) → org_members` |
| Append-only history | Read-only grants + update-blocking trigger |
| Input validation before the database | `src/lib/leads.functions.ts` (server functions, signed-in caller only) |

The browser never uses the service role. `src/lib/leads.ts` repeats the phone/stage rules only for
instant feedback; `src/test/leadhub.db.test.ts` checks both copies against one list.

## Tenancy mapping for the live app — NOT done, needs a decision

The migrations add structure only. They create **no organization and no membership**, so after
accepting this draft LeadHub shows "No workspace access" to every real account until memberships exist.
This is deliberate: mapping real people to an organization and role needs real account data and the
owner's decision, and must not be guessed.

Decisions needed from the owner before a separate, reviewed data change:

1. Organization name(s). Phase 1 allows one organization per person.
2. Which real accounts are managers and which are agents. (Existing call-log managers in `user_roles`
   and the `staff_emails` team list are *not* converted automatically.)
3. Whether the team list should later become the membership source, and who may manage memberships
   (Phase 1 has no screen for this).

Proposed shape of that later change (not applied anywhere):

```sql
-- to be filled with real ids by the owner, run once, reviewed separately
insert into public.organizations (name) values ('<organization name>') returning id;
insert into public.org_members (org_id, user_id, role, display_name)
values ('<org id>', '<auth user id>', 'manager', '<name>');
```

## Draft-only example data

`db/seed.sql` holds invented accounts, one demo organization with example leads, and two test
organizations used by the automated checks. It is applied to drafts only and never to the live app.

## Known limits

- No screen to manage organizations or memberships.
- Lists load the 100 (LeadHub) / 300 (Pipeline, My Workspace) most recently updated leads.
- "Due today" uses the viewer's device time zone; Command Center uses "overdue" and "next 24 hours".
- An agent adding a number that already exists in the organization is told it exists (no details shown).
- In this draft the database grants broad default table rights, so migration `0004` revokes them
  explicitly; row-level security is the barrier in either case.
- Recording, calls, team list and file storage are unchanged.
