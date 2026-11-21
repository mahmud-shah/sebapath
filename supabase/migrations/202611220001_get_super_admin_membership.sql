begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_super_admin_membership(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  membership_data jsonb;
begin
  caller_access := public.get_staff_access();

  if (caller_access ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_user_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_MEMBERSHIP_QUERY';
  end if;

  select jsonb_build_object(
    'is_active', membership.is_active,
    'revision', membership.revision
  )
  into membership_data
  from sebapath_private.super_admins as membership
  where membership.user_id = p_user_id;

  return jsonb_build_object(
    'user_id', p_user_id,
    'membership', membership_data
  );
end;
$$;

revoke all on function
  public.get_super_admin_membership(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.get_super_admin_membership(uuid)
to authenticated;

commit;
