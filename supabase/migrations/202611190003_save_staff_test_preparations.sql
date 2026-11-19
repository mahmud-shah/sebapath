begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.test_preparation_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  test_id uuid not null,
  previous_value jsonb not null,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index test_preparation_audit_hospital_time_idx
on sebapath_private.test_preparation_audit_log (hospital_id, occurred_at desc);

create index test_preparation_audit_test_time_idx
on sebapath_private.test_preparation_audit_log (test_id, occurred_at desc);

alter table sebapath_private.test_preparation_audit_log enable row level security;

revoke all on table sebapath_private.test_preparation_audit_log
from public, anon, authenticated, service_role;

create function sebapath_private.list_test_preparations(
  p_hospital_id uuid,
  p_test_id uuid
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'preparation_id', step.preparation_id,
        'instruction_bn', step.instruction_bn,
        'instruction_en', step.instruction_en
      )
      order by step.display_order
    ),
    '[]'::jsonb
  )
  from public.test_preparations as step
  where step.hospital_id = p_hospital_id
    and step.test_id = p_test_id;
$$;

revoke all on function sebapath_private.list_test_preparations(uuid, uuid)
from public, anon, authenticated, service_role;

create function public.save_staff_test_preparations(
  p_hospital_id uuid,
  p_test_id uuid,
  p_expected_preparations jsonb,
  p_preparations jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  actor_id uuid;
  element jsonb;
  text_value text;
  expected_value jsonb;
  current_value jsonb;
  desired_value jsonb;
  next_value jsonb;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_test_id is null
    or jsonb_typeof(p_expected_preparations) is distinct from 'array'
    or jsonb_typeof(p_preparations) is distinct from 'array'
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
  end if;

  if jsonb_array_length(p_expected_preparations) > 20
    or jsonb_array_length(p_preparations) > 20
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
  end if;

  for element in select value from jsonb_array_elements(p_expected_preparations) loop
    if jsonb_typeof(element) is distinct from 'object' then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
    end if;

    if (select array_agg(key order by key) from jsonb_object_keys(element) as key)
        is distinct from array['instruction_bn', 'instruction_en', 'preparation_id']
      or jsonb_typeof(element -> 'preparation_id') is distinct from 'string'
      or element ->> 'preparation_id'
        !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(element -> 'instruction_bn') is distinct from 'string'
      or jsonb_typeof(element -> 'instruction_en') is distinct from 'string'
    then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
    end if;
  end loop;

  for element in select value from jsonb_array_elements(p_preparations) loop
    if jsonb_typeof(element) is distinct from 'object' then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
    end if;

    if (select array_agg(key order by key) from jsonb_object_keys(element) as key)
        is distinct from array['instruction_bn', 'instruction_en']
      or jsonb_typeof(element -> 'instruction_bn') is distinct from 'string'
      or jsonb_typeof(element -> 'instruction_en') is distinct from 'string'
    then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
    end if;

    foreach text_value in array array[element ->> 'instruction_bn', element ->> 'instruction_en'] loop
      if char_length(btrim(text_value)) not between 1 and 1500 then
        raise exception using
          errcode = '22023', message = 'INVALID_TEST_PREPARATIONS_CHANGE';
      end if;
    end loop;
  end loop;

  if not sebapath_private.can_manage_hospital(p_hospital_id) then
    raise exception using
      errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  -- Serialize with staff role changes and other staff saves.
  update sebapath_private.admin_role_lock
  set revision = revision + 1
  where singleton = true;

  if not found then
    raise exception using
      errcode = '55000', message = 'ROLE_LOCK_UNAVAILABLE';
  end if;

  actor_id := auth.uid();

  perform 1
  from auth.users
  where id = actor_id
  for share;

  perform public.get_staff_access();

  if not sebapath_private.can_manage_hospital(p_hospital_id) then
    raise exception using
      errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id
  for key share;

  if not found then
    raise exception using
      errcode = '22023', message = 'HOSPITAL_NOT_FOUND';
  end if;

  perform 1
  from public.tests
  where test_id = p_test_id
    and hospital_id = p_hospital_id
  for no key update;

  if not found then
    raise exception using
      errcode = '22023', message = 'TEST_NOT_FOUND';
  end if;

  current_value := sebapath_private.list_test_preparations(p_hospital_id, p_test_id);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'preparation_id', (expected.value ->> 'preparation_id')::uuid,
        'instruction_bn', expected.value ->> 'instruction_bn',
        'instruction_en', expected.value ->> 'instruction_en'
      )
      order by expected.position
    ),
    '[]'::jsonb
  )
  into expected_value
  from jsonb_array_elements(p_expected_preparations)
    with ordinality as expected(value, position);

  if expected_value <> current_value then
    raise exception using
      errcode = 'P0001', message = 'TEST_PREPARATIONS_CHANGE_CONFLICT';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'instruction_bn', btrim(desired.value ->> 'instruction_bn'),
        'instruction_en', btrim(desired.value ->> 'instruction_en')
      )
      order by desired.position
    ),
    '[]'::jsonb
  )
  into desired_value
  from jsonb_array_elements(p_preparations) with ordinality as desired(value, position);

  if desired_value = (
    select coalesce(
      jsonb_agg(item.value - 'preparation_id' order by item.position),
      '[]'::jsonb
    )
    from jsonb_array_elements(current_value) with ordinality as item(value, position)
  ) then
    return jsonb_build_object(
      'hospital_id', p_hospital_id,
      'test_id', p_test_id,
      'preparations', current_value
    );
  end if;

  delete from public.test_preparations
  where hospital_id = p_hospital_id
    and test_id = p_test_id;

  insert into public.test_preparations (
    hospital_id, test_id, instruction_bn, instruction_en, display_order
  )
  select
    p_hospital_id,
    p_test_id,
    btrim(desired.value ->> 'instruction_bn'),
    btrim(desired.value ->> 'instruction_en'),
    desired.position
  from jsonb_array_elements(p_preparations) with ordinality as desired(value, position);

  next_value := sebapath_private.list_test_preparations(p_hospital_id, p_test_id);

  insert into sebapath_private.test_preparation_audit_log (
    actor_user_id, hospital_id, test_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, p_test_id, current_value, next_value
  );

  return jsonb_build_object(
    'hospital_id', p_hospital_id,
    'test_id', p_test_id,
    'preparations', next_value
  );
end;
$$;

revoke all on function public.save_staff_test_preparations(uuid, uuid, jsonb, jsonb)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_test_preparations(uuid, uuid, jsonb, jsonb)
to authenticated;

revoke insert, update, delete, truncate on table public.test_preparations
from public, anon, authenticated;

-- Explicitly remove any column-level write grants too.
do $$
declare
  column_list text;
  role_name text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum)
  into column_list
  from pg_catalog.pg_attribute
  where attrelid = 'public.test_preparations'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.test_preparations
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.test_preparations', 'INSERT')
      or has_any_column_privilege(role_name, 'public.test_preparations', 'UPDATE')
      or has_table_privilege(role_name, 'public.test_preparations', 'DELETE')
      or has_table_privilege(role_name, 'public.test_preparations', 'TRUNCATE')
    then
      raise exception 'Direct test preparation writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
