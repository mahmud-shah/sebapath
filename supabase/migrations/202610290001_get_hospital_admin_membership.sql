begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_hospital_admin_membership(
  p_hospital_id uuid,
  p_user_id uuid
)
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

  if p_hospital_id is null or p_user_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_MEMBERSHIP_QUERY';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'HOSPITAL_NOT_FOUND';
  end if;

  select jsonb_build_object(
    'is_active', membership.is_active,
    'revision', membership.revision
  )
  into membership_data
  from public.hospital_admins as membership
  where membership.hospital_id = p_hospital_id
    and membership.user_id = p_user_id;

  return jsonb_build_object(
    'hospital_id', p_hospital_id,
    'user_id', p_user_id,
    'membership', membership_data
  );
end;
$$;

revoke all on function
  public.get_hospital_admin_membership(uuid, uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.get_hospital_admin_membership(uuid, uuid)
to authenticated;

commit;