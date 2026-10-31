begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_hospitals()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  hospitals jsonb;
begin
  caller_access := public.get_staff_access();

  if coalesce(caller_access ->> 'role', '') not in (
    'super-admin',
    'hospital-admin'
  ) then
    raise exception using
      errcode = '42501',
      message = 'STAFF_ACCESS_REQUIRED';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'hospital_id', hospital.hospital_id,
        'name_bn', hospital.name_bn,
        'name_en', hospital.name_en,
        'is_demo', hospital.is_demo,
        'is_active', hospital.is_active
      )
      order by hospital.name_en, hospital.hospital_id
    ),
    '[]'::jsonb
  )
  into hospitals
  from public.hospitals as hospital
  where sebapath_private.can_manage_hospital(hospital.hospital_id);

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospitals', hospitals
  );
end;
$$;

revoke all on function public.get_staff_hospitals()
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_hospitals()
to authenticated;

commit;