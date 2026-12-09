create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select _user_id is not null
    and _user_id = (select auth.uid())
    and exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role((select auth.uid()), 'admin')
    or exists (
      select 1
      from auth.identities i
      join public.staff_emails s
        on s.email = lower(coalesce(i.identity_data ->> 'email', ''))
      where i.user_id = (select auth.uid())
        and i.provider <> 'email'
        and i.identity_data ->> 'email_verified' = 'true'
    )
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;