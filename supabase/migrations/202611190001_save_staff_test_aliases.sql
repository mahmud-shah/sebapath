begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.test_alias_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  test_id uuid not null,
  previous_value jsonb not null,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index test_alias_audit_hospital_time_idx
on sebapath_private.test_alias_audit_log (hospital_id, occurred_at desc);

create index test_alias_audit_test_time_idx
on sebapath_private.test_alias_audit_log (test_id, occurred_at desc);

alter table sebapath_private.test_alias_audit_log enable row level security;

revoke all on table sebapath_private.test_alias_audit_log
from public, anon, authenticated, service_role;

create function sebapath_private.list_test_aliases(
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
        'alias_id', existing.alias_id,
        'alias', existing.alias,
        'language', existing.language
      )
      order by
        case existing.language when 'bn' then 1 when 'en' then 2 else 3 end,
        lower(existing.alias),
        existing.alias_id
    ),
    '[]'::jsonb
  )
  from public.test_aliases as existing
  where existing.hospital_id = p_hospital_id
    and existing.test_id = p_test_id;
$$;

revoke all on function sebapath_private.list_test_aliases(uuid, uuid)
from public, anon, authenticated, service_role;

create function public.save_staff_test_aliases(
  p_hospital_id uuid,
  p_test_id uuid,
  p_expected_aliases jsonb,
  p_aliases jsonb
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
  alias_key text;
  alias_keys text[] := array[]::text[];
  expected_value jsonb;
  current_value jsonb;
  desired_value jsonb;
  next_value jsonb;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_test_id is null
    or jsonb_typeof(p_expected_aliases) is distinct from 'array'
    or jsonb_typeof(p_aliases) is distinct from 'array'
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
  end if;

  if jsonb_array_length(p_expected_aliases) > 20
    or jsonb_array_length(p_aliases) > 20
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
  end if;

  for element in select value from jsonb_array_elements(p_expected_aliases) loop
    if jsonb_typeof(element) is distinct from 'object' then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
    end if;

    if (select array_agg(key order by key) from jsonb_object_keys(element) as key)
        is distinct from array['alias', 'alias_id', 'language']
      or jsonb_typeof(element -> 'alias_id') is distinct from 'string'
      or element ->> 'alias_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(element -> 'alias') is distinct from 'string'
      or jsonb_typeof(element -> 'language') is distinct from 'string'
    then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
    end if;
  end loop;

  for element in select value from jsonb_array_elements(p_aliases) loop
    if jsonb_typeof(element) is distinct from 'object' then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
    end if;

    if (select array_agg(key order by key) from jsonb_object_keys(element) as key)
        is distinct from array['alias', 'language']
      or jsonb_typeof(element -> 'alias') is distinct from 'string'
      or char_length(btrim(element ->> 'alias')) not between 1 and 240
      or jsonb_typeof(element -> 'language') is distinct from 'string'
      or element ->> 'language' not in ('bn', 'en', 'banglish')
    then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
    end if;

    alias_key := lower(btrim(element ->> 'alias'));

    if alias_key = any(alias_keys) then
      raise exception using
        errcode = '22023', message = 'INVALID_TEST_ALIASES_CHANGE';
    end if;

    alias_keys := alias_keys || alias_key;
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

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'alias_id', existing.alias_id,
        'alias', existing.alias,
        'language', existing.language
      )
      order by existing.alias_id
    ),
    '[]'::jsonb
  )
  into current_value
  from public.test_aliases as existing
  where existing.hospital_id = p_hospital_id
    and existing.test_id = p_test_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'alias_id', (expected.value ->> 'alias_id')::uuid,
        'alias', expected.value ->> 'alias',
        'language', expected.value ->> 'language'
      )
      order by (expected.value ->> 'alias_id')::uuid
    ),
    '[]'::jsonb
  )
  into expected_value
  from jsonb_array_elements(p_expected_aliases) as expected;

  if expected_value <> current_value then
    raise exception using
      errcode = 'P0001', message = 'TEST_ALIASES_CHANGE_CONFLICT';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'alias', btrim(desired.value ->> 'alias'),
        'language', desired.value ->> 'language'
      )
      order by lower(btrim(desired.value ->> 'alias'))
    ),
    '[]'::jsonb
  )
  into desired_value
  from jsonb_array_elements(p_aliases) as desired;

  if desired_value = (
    select coalesce(
      jsonb_agg(
        jsonb_build_object('alias', existing.alias, 'language', existing.language)
        order by lower(btrim(existing.alias))
      ),
      '[]'::jsonb
    )
    from public.test_aliases as existing
    where existing.hospital_id = p_hospital_id
      and existing.test_id = p_test_id
  ) then
    return jsonb_build_object(
      'hospital_id', p_hospital_id,
      'test_id', p_test_id,
      'aliases', sebapath_private.list_test_aliases(p_hospital_id, p_test_id)
    );
  end if;

  delete from public.test_aliases as existing
  where existing.hospital_id = p_hospital_id
    and existing.test_id = p_test_id
    and not (lower(btrim(existing.alias)) = any(alias_keys));

  update public.test_aliases as existing
  set alias = btrim(desired.value ->> 'alias'),
      language = desired.value ->> 'language'
  from jsonb_array_elements(p_aliases) as desired
  where existing.hospital_id = p_hospital_id
    and existing.test_id = p_test_id
    and lower(btrim(existing.alias)) = lower(btrim(desired.value ->> 'alias'))
    and (
      existing.alias <> btrim(desired.value ->> 'alias')
      or existing.language <> desired.value ->> 'language'
    );

  insert into public.test_aliases (hospital_id, test_id, alias, language)
  select
    p_hospital_id,
    p_test_id,
    btrim(desired.value ->> 'alias'),
    desired.value ->> 'language'
  from jsonb_array_elements(p_aliases) as desired
  where not exists (
    select 1
    from public.test_aliases as existing
    where existing.hospital_id = p_hospital_id
      and existing.test_id = p_test_id
      and lower(btrim(existing.alias)) = lower(btrim(desired.value ->> 'alias'))
  );

  next_value := sebapath_private.list_test_aliases(p_hospital_id, p_test_id);

  insert into sebapath_private.test_alias_audit_log (
    actor_user_id, hospital_id, test_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, p_test_id, current_value, next_value
  );

  return jsonb_build_object(
    'hospital_id', p_hospital_id,
    'test_id', p_test_id,
    'aliases', next_value
  );
end;
$$;

revoke all on function public.save_staff_test_aliases(uuid, uuid, jsonb, jsonb)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_test_aliases(uuid, uuid, jsonb, jsonb)
to authenticated;

revoke insert, update, delete, truncate on table public.test_aliases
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
  where attrelid = 'public.test_aliases'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.test_aliases
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.test_aliases', 'INSERT')
      or has_any_column_privilege(role_name, 'public.test_aliases', 'UPDATE')
      or has_table_privilege(role_name, 'public.test_aliases', 'DELETE')
      or has_table_privilege(role_name, 'public.test_aliases', 'TRUNCATE')
    then
      raise exception 'Direct test alias writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
