begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.test_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  test_id uuid not null,
  previous_value jsonb,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index test_audit_hospital_time_idx
on sebapath_private.test_audit_log (hospital_id, occurred_at desc);

create index test_audit_test_time_idx
on sebapath_private.test_audit_log (test_id, occurred_at desc);

alter table sebapath_private.test_audit_log enable row level security;

revoke all on table sebapath_private.test_audit_log
from public, anon, authenticated, service_role;

create function public.save_staff_test(
  p_hospital_id uuid,
  p_test_id uuid,
  p_department_id uuid,
  p_room_id uuid,
  p_payment_room_id uuid,
  p_slug text,
  p_name_bn text,
  p_name_en text,
  p_explanation_bn text,
  p_explanation_en text,
  p_operating_hours_bn text,
  p_operating_hours_en text,
  p_sample_collection_hours_bn text,
  p_sample_collection_hours_en text,
  p_report_delivery_bn text,
  p_report_delivery_en text,
  p_fasting_required boolean,
  p_token_required boolean,
  p_appointment_required boolean,
  p_cost_type text,
  p_cost_amount numeric,
  p_price_source text,
  p_price_verified boolean,
  p_is_active boolean,
  p_expected_revision bigint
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
  previous_test public.tests%rowtype;
  saved_test public.tests%rowtype;
  verified_at timestamptz;
  desired_value jsonb;
  previous_value jsonb;
  next_value jsonb;
  violated_constraint text;
  text_value text;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_department_id is null
    or p_slug is null
    or char_length(p_slug) not between 2 and 120
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_is_active is null
    or p_price_verified is null
    or (p_test_id is null and p_expected_revision is not null)
    or (
      p_test_id is not null
      and (
        p_expected_revision is null
        or p_expected_revision not between 0 and 9007199254740991
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_CHANGE';
  end if;

  foreach text_value in array array[p_name_bn, p_name_en] loop
    if text_value is null
      or char_length(btrim(text_value)) not between 1 and 240
    then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_CHANGE';
    end if;
  end loop;

  foreach text_value in array array[p_explanation_bn, p_explanation_en] loop
    if text_value is null
      or char_length(btrim(text_value)) not between 1 and 3000
    then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_CHANGE';
    end if;
  end loop;

  if (p_operating_hours_bn is null) <> (p_operating_hours_en is null)
    or (
      p_operating_hours_bn is not null
      and (
        char_length(btrim(p_operating_hours_bn)) not between 1 and 500
        or char_length(btrim(p_operating_hours_en)) not between 1 and 500
      )
    )
    or (p_sample_collection_hours_bn is null) <> (p_sample_collection_hours_en is null)
    or (
      p_sample_collection_hours_bn is not null
      and (
        char_length(btrim(p_sample_collection_hours_bn)) not between 1 and 500
        or char_length(btrim(p_sample_collection_hours_en)) not between 1 and 500
      )
    )
    or (p_report_delivery_bn is null) <> (p_report_delivery_en is null)
    or (
      p_report_delivery_bn is not null
      and (
        char_length(btrim(p_report_delivery_bn)) not between 1 and 1000
        or char_length(btrim(p_report_delivery_en)) not between 1 and 1000
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_CHANGE';
  end if;

  if (p_cost_type is not null and p_cost_type not in ('free', 'subsidized', 'paid'))
    or (
      p_cost_amount is not null
      and (
        p_cost_amount not between 0 and 99999999.99
        or p_cost_amount <> round(p_cost_amount, 2)
      )
    )
    or (p_cost_type is null and p_cost_amount is not null)
    or (p_cost_type = 'free' and p_cost_amount is distinct from 0)
    or (p_cost_type in ('subsidized', 'paid') and p_cost_amount = 0)
    or (
      p_price_source is not null
      and char_length(btrim(p_price_source)) not between 1 and 1000
    )
    or (
      p_price_verified
      and (p_cost_amount is null or p_price_source is null)
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_CHANGE';
  end if;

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
  from public.departments
  where department_id = p_department_id
    and hospital_id = p_hospital_id
  for key share;

  if not found then
    raise exception using
      errcode = '22023', message = 'DEPARTMENT_NOT_FOUND';
  end if;

  if p_room_id is not null then
    perform 1
    from public.rooms
    where room_id = p_room_id
      and hospital_id = p_hospital_id
    for key share;

    if not found then
      raise exception using
        errcode = '22023', message = 'ROOM_NOT_FOUND';
    end if;
  end if;

  if p_payment_room_id is not null then
    perform 1
    from public.rooms
    where room_id = p_payment_room_id
      and hospital_id = p_hospital_id
    for key share;

    if not found then
      raise exception using
        errcode = '22023', message = 'ROOM_NOT_FOUND';
    end if;
  end if;

  if p_test_id is not null then
    select *
    into previous_test
    from public.tests
    where test_id = p_test_id
      and hospital_id = p_hospital_id
    for update;

    if not found then
      raise exception using
        errcode = '22023', message = 'TEST_NOT_FOUND';
    end if;

    if previous_test.revision <> p_expected_revision then
      raise exception using
        errcode = 'P0001', message = 'TEST_CHANGE_CONFLICT';
    end if;
  end if;

  if p_price_verified then
    verified_at := clock_timestamp();
  elsif p_test_id is not null
    and previous_test.cost_type is not distinct from p_cost_type
    and previous_test.cost_amount is not distinct from p_cost_amount
    and previous_test.price_source is not distinct from btrim(p_price_source)
  then
    verified_at := previous_test.price_verified_at;
  else
    verified_at := null;
  end if;

  desired_value := jsonb_build_object(
    'hospital_id', p_hospital_id,
    'department_id', p_department_id,
    'room_id', p_room_id,
    'payment_room_id', p_payment_room_id,
    'slug', p_slug,
    'name_bn', btrim(p_name_bn),
    'name_en', btrim(p_name_en),
    'explanation_bn', btrim(p_explanation_bn),
    'explanation_en', btrim(p_explanation_en),
    'operating_hours_bn', btrim(p_operating_hours_bn),
    'operating_hours_en', btrim(p_operating_hours_en),
    'sample_collection_hours_bn', btrim(p_sample_collection_hours_bn),
    'sample_collection_hours_en', btrim(p_sample_collection_hours_en),
    'report_delivery_bn', btrim(p_report_delivery_bn),
    'report_delivery_en', btrim(p_report_delivery_en),
    'fasting_required', p_fasting_required,
    'token_required', p_token_required,
    'appointment_required', p_appointment_required,
    'cost_type', p_cost_type,
    'cost_amount', p_cost_amount,
    'price_source', btrim(p_price_source),
    'price_verified_at', verified_at,
    'is_active', p_is_active
  );

  if p_test_id is not null then
    previous_value := jsonb_build_object(
      'test_id', previous_test.test_id,
      'hospital_id', previous_test.hospital_id,
      'department_id', previous_test.department_id,
      'room_id', previous_test.room_id,
      'payment_room_id', previous_test.payment_room_id,
      'slug', previous_test.slug,
      'name_bn', previous_test.name_bn,
      'name_en', previous_test.name_en,
      'explanation_bn', previous_test.explanation_bn,
      'explanation_en', previous_test.explanation_en,
      'operating_hours_bn', previous_test.operating_hours_bn,
      'operating_hours_en', previous_test.operating_hours_en,
      'sample_collection_hours_bn', previous_test.sample_collection_hours_bn,
      'sample_collection_hours_en', previous_test.sample_collection_hours_en,
      'report_delivery_bn', previous_test.report_delivery_bn,
      'report_delivery_en', previous_test.report_delivery_en,
      'fasting_required', previous_test.fasting_required,
      'token_required', previous_test.token_required,
      'appointment_required', previous_test.appointment_required,
      'cost_type', previous_test.cost_type,
      'cost_amount', previous_test.cost_amount,
      'price_source', previous_test.price_source,
      'price_verified_at', previous_test.price_verified_at,
      'is_active', previous_test.is_active,
      'revision', previous_test.revision
    );

    if previous_value - 'test_id' - 'revision' = desired_value then
      return previous_value;
    end if;

    if previous_test.revision >= 9007199254740991 then
      raise exception using
        errcode = '22023', message = 'TEST_REVISION_LIMIT';
    end if;
  end if;

  begin
    if p_test_id is null then
      insert into public.tests (
        hospital_id, department_id, room_id, payment_room_id, slug,
        name_bn, name_en, explanation_bn, explanation_en,
        operating_hours_bn, operating_hours_en,
        sample_collection_hours_bn, sample_collection_hours_en,
        report_delivery_bn, report_delivery_en,
        fasting_required, token_required, appointment_required,
        cost_type, cost_amount, price_source, price_verified_at,
        is_active
      )
      values (
        p_hospital_id, p_department_id, p_room_id, p_payment_room_id, p_slug,
        btrim(p_name_bn), btrim(p_name_en),
        btrim(p_explanation_bn), btrim(p_explanation_en),
        btrim(p_operating_hours_bn), btrim(p_operating_hours_en),
        btrim(p_sample_collection_hours_bn), btrim(p_sample_collection_hours_en),
        btrim(p_report_delivery_bn), btrim(p_report_delivery_en),
        p_fasting_required, p_token_required, p_appointment_required,
        p_cost_type, p_cost_amount, btrim(p_price_source), verified_at,
        p_is_active
      )
      returning * into saved_test;
    else
      update public.tests
      set department_id = p_department_id,
          room_id = p_room_id,
          payment_room_id = p_payment_room_id,
          slug = p_slug,
          name_bn = btrim(p_name_bn),
          name_en = btrim(p_name_en),
          explanation_bn = btrim(p_explanation_bn),
          explanation_en = btrim(p_explanation_en),
          operating_hours_bn = btrim(p_operating_hours_bn),
          operating_hours_en = btrim(p_operating_hours_en),
          sample_collection_hours_bn = btrim(p_sample_collection_hours_bn),
          sample_collection_hours_en = btrim(p_sample_collection_hours_en),
          report_delivery_bn = btrim(p_report_delivery_bn),
          report_delivery_en = btrim(p_report_delivery_en),
          fasting_required = p_fasting_required,
          token_required = p_token_required,
          appointment_required = p_appointment_required,
          cost_type = p_cost_type,
          cost_amount = p_cost_amount,
          price_source = btrim(p_price_source),
          price_verified_at = verified_at,
          is_active = p_is_active
      where test_id = p_test_id
        and hospital_id = p_hospital_id
      returning * into saved_test;
    end if;
  exception
    when unique_violation then
      get stacked diagnostics violated_constraint = constraint_name;

      if violated_constraint = 'tests_hospital_slug_unique' then
        raise exception using
          errcode = 'P0001', message = 'TEST_SLUG_CONFLICT';
      end if;

      raise;
  end;

  next_value := desired_value || jsonb_build_object(
    'test_id', saved_test.test_id,
    'revision', saved_test.revision
  );

  insert into sebapath_private.test_audit_log (
    actor_user_id, hospital_id, test_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, saved_test.test_id, previous_value, next_value
  );

  return next_value;
end;
$$;

revoke all on function public.save_staff_test(
  uuid, uuid, uuid, uuid, uuid, text, text, text, text, text,
  text, text, text, text, text, text,
  boolean, boolean, boolean, text, numeric, text, boolean, boolean, bigint
)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_test(
  uuid, uuid, uuid, uuid, uuid, text, text, text, text, text,
  text, text, text, text, text, text,
  boolean, boolean, boolean, text, numeric, text, boolean, boolean, bigint
)
to authenticated;

revoke insert, update, delete, truncate on table public.tests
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
  where attrelid = 'public.tests'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.tests
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.tests', 'INSERT')
      or has_any_column_privilege(role_name, 'public.tests', 'UPDATE')
      or has_table_privilege(role_name, 'public.tests', 'DELETE')
      or has_table_privilege(role_name, 'public.tests', 'TRUNCATE')
    then
      raise exception 'Direct test writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
