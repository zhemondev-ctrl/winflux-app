-- A manager adds an existing account to their own workspace. The account is made by the server
-- beforehand; this function decides who may add it and refuses anyone already in a workspace.
create or replace function public.org_member_add(
  p_user_id uuid,
  p_display_name text,
  p_role public.org_role default 'agent'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if v_org is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if public.my_org_role() <> 'manager' then raise exception 'manager_only' using errcode = '42501'; end if;
  if length(v_name) < 1 or length(v_name) > 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if p_role is null then raise exception 'invalid_role' using errcode = '22023'; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  if exists (select 1 from public.org_members where user_id = p_user_id) then
    raise exception 'already_member' using errcode = '23505';
  end if;
  insert into public.org_members (org_id, user_id, role, display_name)
  values (v_org, p_user_id, p_role, v_name);
end;
$$;
revoke execute on function public.org_member_add(uuid, text, public.org_role) from public, anon;
grant execute on function public.org_member_add(uuid, text, public.org_role) to authenticated;

-- A manager switches a member of their own workspace off or on again; never themselves.
create or replace function public.org_member_set_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
begin
  if v_org is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if public.my_org_role() <> 'manager' then raise exception 'manager_only' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_change_self' using errcode = '22023'; end if;
  update public.org_members set active = coalesce(p_active, false)
  where org_id = v_org and user_id = p_user_id;
  if not found then raise exception 'invalid_member' using errcode = '22023'; end if;
end;
$$;
revoke execute on function public.org_member_set_active(uuid, boolean) from public, anon;
grant execute on function public.org_member_set_active(uuid, boolean) to authenticated;