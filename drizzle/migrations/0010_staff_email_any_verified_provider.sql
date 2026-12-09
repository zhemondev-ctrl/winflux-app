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
        and i.identity_data ->> 'email_verified' = 'true'
    )
$$;