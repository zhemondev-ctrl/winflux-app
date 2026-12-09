create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "People can read their own roles"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()));

-- The account that exists when the call log is created belongs to the owner.
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users;

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  staff_name text not null default '',
  phone_number text not null,
  contact_name text not null default '',
  direction text not null check (direction in ('incoming', 'outgoing', 'missed')),
  called_at timestamptz not null default now(),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  notes text not null default '',
  recording_path text,
  created_at timestamptz not null default now()
);
create index calls_user_id_called_at_idx on public.calls (user_id, called_at desc);
create index calls_called_at_idx on public.calls (called_at desc);

grant select, insert, update, delete on public.calls to authenticated;
grant all on public.calls to service_role;
alter table public.calls enable row level security;

create policy "Owners and managers can read calls"
on public.calls for select to authenticated
using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create policy "People can add their own calls"
on public.calls for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "People can edit their own calls"
on public.calls for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Owners and managers can delete calls"
on public.calls for delete to authenticated
using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

-- The staff name shown to managers comes from the signed-in account, not from what the browser sends.
create or replace function public.set_call_staff_name()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.staff_name := coalesce(
    nullif(auth.jwt() -> 'user_metadata' ->> 'full_name', ''),
    nullif(auth.jwt() ->> 'email', ''),
    new.staff_name
  );
  return new;
end;
$$;

create trigger calls_set_staff_name
before insert on public.calls
for each row execute function public.set_call_staff_name();

create policy "Owners and managers can open call recordings"
on storage.objects for select to authenticated
using (
  bucket_id = 'call-recordings'
  and ((storage.foldername(name))[1] = (select auth.uid())::text
       or (select public.has_role((select auth.uid()), 'admin')))
);

create policy "People can attach recordings in their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'call-recordings'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Owners and managers can remove call recordings"
on storage.objects for delete to authenticated
using (
  bucket_id = 'call-recordings'
  and ((storage.foldername(name))[1] = (select auth.uid())::text
       or (select public.has_role((select auth.uid()), 'admin')))
);