begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_departments(p_hospital_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  department_list jsonb;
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

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'HOSPITAL_NOT_FOUND';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'department_id', department.department_id,
        'hospital_id', department.hospital_id,
        'slug', department.slug,
        'name_bn', department.name_bn,
        'name_en', department.name_en,
        'is_active', department.is_active,
        'revision', department.revision
      )
      order by department.slug, department.department_id
    ),
    '[]'::jsonb
  )
  into department_list
  from public.departments as department
  where department.hospital_id = p_hospital_id;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'departments', department_list
  );
end;
$$;

revoke all on function public.get_staff_departments(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_departments(uuid)
to authenticated;

commit;