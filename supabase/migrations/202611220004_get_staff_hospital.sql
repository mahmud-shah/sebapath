begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_hospital(p_hospital_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  hospital_data jsonb;
begin
  caller_access := public.get_staff_access();

  if p_hospital_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_HOSPITAL_ID';
  end if;

  if not coalesce(
    sebapath_private.can_manage_hospital(p_hospital_id),
    false
  ) then
    raise exception using
      errcode = '42501',
      message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  select sebapath_private.hospital_value(hospital)
  into hospital_data
  from public.hospitals as hospital
  where hospital.hospital_id = p_hospital_id;

  if hospital_data is null then
    raise exception using
      errcode = '22023',
      message = 'HOSPITAL_NOT_FOUND';
  end if;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital', hospital_data
  );
end;
$$;

revoke all on function public.get_staff_hospital(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_hospital(uuid)
to authenticated;

commit;
