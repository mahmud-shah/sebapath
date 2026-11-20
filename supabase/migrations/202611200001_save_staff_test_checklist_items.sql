begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.test_checklist_item_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  test_id uuid not null,
  previous_value jsonb not null,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index test_checklist_item_audit_hospital_time_idx
on sebapath_private.test_checklist_item_audit_log (hospital_id, occurred_at desc);

create index test_checklist_item_audit_test_time_idx
on sebapath_private.test_checklist_item_audit_log (test_id, occurred_at desc);

alter table sebapath_private.test_checklist_item_audit_log enable row level security;

revoke all on table sebapath_private.test_checklist_item_audit_log
from public, anon, authenticated, service_role;

create function sebapath_private.is_valid_item_id_list(p_item_ids uuid[])
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select p_item_ids is not null
    and coalesce(array_ndims(p_item_ids), 1) = 1
    and cardinality(p_item_ids) <= 50
    -- count(distinct) skips nulls, so this rejects null IDs as well as duplicates.
    and cardinality(p_item_ids) = (
      select count(distinct item_id) from unnest(p_item_ids) as item_id
    );
$$;

revoke all on function sebapath_private.is_valid_item_id_list(uuid[])
from public, anon, authenticated, service_role;

create function public.save_staff_test_checklist_items(
  p_hospital_id uuid,
  p_test_id uuid,
  p_expected_item_ids uuid[],
  p_item_ids uuid[]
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
  current_ids uuid[];
  expected_ids uuid[];
  desired_ids uuid[];
  found_count integer;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_test_id is null
    or not sebapath_private.is_valid_item_id_list(p_expected_item_ids)
    or not sebapath_private.is_valid_item_id_list(p_item_ids)
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE';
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
  from public.tests
  where test_id = p_test_id
    and hospital_id = p_hospital_id
  for no key update;

  if not found then
    raise exception using
      errcode = '22023', message = 'TEST_NOT_FOUND';
  end if;

  current_ids := array(
    select link.item_id
    from public.test_checklist_items as link
    where link.hospital_id = p_hospital_id
      and link.test_id = p_test_id
    order by link.item_id
  );

  expected_ids := array(
    select item_id from unnest(p_expected_item_ids) as item_id order by item_id
  );

  if expected_ids <> current_ids then
    raise exception using
      errcode = 'P0001', message = 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT';
  end if;

  desired_ids := array(
    select item_id from unnest(p_item_ids) as item_id order by item_id
  );

  select count(*)
  into found_count
  from (
    select 1
    from public.checklist_items as item
    where item.hospital_id = p_hospital_id
      and item.item_id = any(desired_ids)
    for key share
  ) as locked_items;

  if found_count <> cardinality(desired_ids) then
    raise exception using
      errcode = '22023', message = 'CHECKLIST_ITEM_NOT_FOUND';
  end if;

  if desired_ids = current_ids then
    return jsonb_build_object(
      'hospital_id', p_hospital_id,
      'test_id', p_test_id,
      'item_ids', to_jsonb(current_ids)
    );
  end if;

  delete from public.test_checklist_items as link
  where link.hospital_id = p_hospital_id
    and link.test_id = p_test_id
    and not (link.item_id = any(desired_ids));

  insert into public.test_checklist_items (hospital_id, test_id, item_id)
  select p_hospital_id, p_test_id, item_id
  from unnest(desired_ids) as item_id
  where not (item_id = any(current_ids));

  insert into sebapath_private.test_checklist_item_audit_log (
    actor_user_id, hospital_id, test_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, p_test_id, to_jsonb(current_ids), to_jsonb(desired_ids)
  );

  return jsonb_build_object(
    'hospital_id', p_hospital_id,
    'test_id', p_test_id,
    'item_ids', to_jsonb(desired_ids)
  );
end;
$$;

revoke all on function public.save_staff_test_checklist_items(uuid, uuid, uuid[], uuid[])
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_test_checklist_items(uuid, uuid, uuid[], uuid[])
to authenticated;

revoke insert, update, delete, truncate on table public.test_checklist_items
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
  where attrelid = 'public.test_checklist_items'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.test_checklist_items
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.test_checklist_items', 'INSERT')
      or has_any_column_privilege(role_name, 'public.test_checklist_items', 'UPDATE')
      or has_table_privilege(role_name, 'public.test_checklist_items', 'DELETE')
      or has_table_privilege(role_name, 'public.test_checklist_items', 'TRUNCATE')
    then
      raise exception 'Direct test checklist item writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
