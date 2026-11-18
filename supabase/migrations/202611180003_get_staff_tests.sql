begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_tests(p_hospital_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  test_list jsonb;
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
        'test_id', test.test_id,
        'hospital_id', test.hospital_id,
        'department_id', test.department_id,
        'room_id', test.room_id,
        'payment_room_id', test.payment_room_id,
        'slug', test.slug,
        'name_bn', test.name_bn,
        'name_en', test.name_en,
        'explanation_bn', test.explanation_bn,
        'explanation_en', test.explanation_en,
        'operating_hours_bn', test.operating_hours_bn,
        'operating_hours_en', test.operating_hours_en,
        'sample_collection_hours_bn', test.sample_collection_hours_bn,
        'sample_collection_hours_en', test.sample_collection_hours_en,
        'report_delivery_bn', test.report_delivery_bn,
        'report_delivery_en', test.report_delivery_en,
        'fasting_required', test.fasting_required,
        'token_required', test.token_required,
        'appointment_required', test.appointment_required,
        'cost_type', test.cost_type,
        'cost_amount', test.cost_amount,
        'price_source', test.price_source,
        'price_verified_at', test.price_verified_at,
        'is_active', test.is_active,
        'revision', test.revision
      )
      order by test.slug, test.test_id
    ),
    '[]'::jsonb
  )
  into test_list
  from public.tests as test
  where test.hospital_id = p_hospital_id;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'tests', test_list
  );
end;
$$;

revoke all on function public.get_staff_tests(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_tests(uuid)
to authenticated;

commit;