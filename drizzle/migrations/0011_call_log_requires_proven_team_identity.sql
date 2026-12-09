-- A team-list email counts only when the account's own email is confirmed AND the sign-in
-- provider reported that same address as verified. Neither claim alone is enough: accounts made
-- by the server are "confirmed" without a mailbox, and a provider can report an unverified address.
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
      from auth.users u
      join auth.identities i on i.user_id = u.id
      join public.staff_emails s on s.email = lower(u.email)
      where u.id = (select auth.uid())
        and u.email_confirmed_at is not null
        and coalesce(u.is_anonymous, false) = false
        and (u.banned_until is null or u.banned_until < now())
        and lower(coalesce(i.identity_data ->> 'email', '')) = s.email
        and i.identity_data ->> 'email_verified' = 'true'
    )
$$;
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;