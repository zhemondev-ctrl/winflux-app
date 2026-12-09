create table public.staff_emails (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  added_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, insert, delete on public.staff_emails to authenticated;
grant all on public.staff_emails to service_role;
alter table public.staff_emails enable row level security;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.staff_emails
      where email = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
$$;
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;

create policy "Team members can see the team list"
on public.staff_emails for select to authenticated
using ((select public.is_staff()));

create policy "Managers can add team members"
on public.staff_emails for insert to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Managers can remove team members"
on public.staff_emails for delete to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

drop policy "Owners and managers can read calls" on public.calls;
drop policy "People can add their own calls" on public.calls;
drop policy "People can edit their own calls" on public.calls;
drop policy "Owners and managers can delete calls" on public.calls;

create policy "Team members can read all calls"
on public.calls for select to authenticated
using ((select public.is_staff()));

create policy "Team members can add their own calls"
on public.calls for insert to authenticated
with check (user_id = (select auth.uid()) and (select public.is_staff()));

create policy "Team members can edit their own calls"
on public.calls for update to authenticated
using (user_id = (select auth.uid()) and (select public.is_staff()))
with check (user_id = (select auth.uid()));

create policy "Owners and managers can delete calls"
on public.calls for delete to authenticated
using (
  (select public.is_staff())
  and (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')))
);

drop policy "Owners and managers can open call recordings" on storage.objects;
drop policy "People can attach recordings in their own folder" on storage.objects;

create policy "Team members can open call recordings"
on storage.objects for select to authenticated
using (bucket_id = 'call-recordings' and (select public.is_staff()));

create policy "Team members can attach recordings in their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'call-recordings'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.is_staff())
);