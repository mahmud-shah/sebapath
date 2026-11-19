begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.checklist_item_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  item_id uuid not null,
  previous_value jsonb,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index checklist_item_audit_hospital_time_idx
on sebapath_private.checklist_item_audit_log (hospital_id, occurred_at desc);

create index checklist_item_audit_item_time_idx
on sebapath_private.checklist_item_audit_log (item_id, occurred_at desc);

alter table sebapath_private.checklist_item_audit_log enable row level security;

revoke all on table sebapath_private.checklist_item_audit_log
from public, anon, authenticated, service_role;

create function public.save_staff_checklist_item(
  p_hospital_id uuid,
  p_item_id uuid,
  p_slug text,
  p_name_bn text,
  p_name_en text,
  p_description_bn text,
  p_description_en text,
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
  previous_item public.checklist_items%rowtype;
  saved_item public.checklist_items%rowtype;
  previous_value jsonb;
  next_value jsonb;
  violated_constraint text;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_slug is null
    or char_length(p_slug) not between 2 and 120
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_name_bn is null
    or char_length(btrim(p_name_bn)) not between 1 and 240
    or p_name_en is null
    or char_length(btrim(p_name_en)) not between 1 and 240
    or (p_description_bn is null) <> (p_description_en is null)
    or (
      p_description_bn is not null
      and (
        char_length(btrim(p_description_bn)) not between 1 and 1000
        or char_length(btrim(p_description_en)) not between 1 and 1000
      )
    )
    or p_is_active is null
    or (p_item_id is null and p_expected_revision is not null)
    or (
      p_item_id is not null
      and (
        p_expected_revision is null
        or p_expected_revision not between 0 and 9007199254740991
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_CHECKLIST_ITEM_CHANGE';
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

  if p_item_id is not null then
    select *
    into previous_item
    from public.checklist_items
    where item_id = p_item_id
      and hospital_id = p_hospital_id
    for update;

    if not found then
      raise exception using
        errcode = '22023', message = 'CHECKLIST_ITEM_NOT_FOUND';
    end if;

    if previous_item.revision <> p_expected_revision then
      raise exception using
        errcode = 'P0001', message = 'CHECKLIST_ITEM_CHANGE_CONFLICT';
    end if;

    previous_value := jsonb_build_object(
      'item_id', previous_item.item_id,
      'hospital_id', previous_item.hospital_id,
      'slug', previous_item.slug,
      'name_bn', previous_item.name_bn,
      'name_en', previous_item.name_en,
      'description_bn', previous_item.description_bn,
      'description_en', previous_item.description_en,
      'is_active', previous_item.is_active,
      'revision', previous_item.revision
    );

    if previous_item.slug = p_slug
      and previous_item.name_bn = btrim(p_name_bn)
      and previous_item.name_en = btrim(p_name_en)
      and previous_item.description_bn is not distinct from btrim(p_description_bn)
      and previous_item.description_en is not distinct from btrim(p_description_en)
      and previous_item.is_active = p_is_active
    then
      return previous_value;
    end if;

    if previous_item.revision >= 9007199254740991 then
      raise exception using
        errcode = '22023', message = 'CHECKLIST_ITEM_REVISION_LIMIT';
    end if;
  end if;

  begin
    if p_item_id is null then
      insert into public.checklist_items (
        hospital_id, slug, name_bn, name_en, description_bn, description_en, is_active
      )
      values (
        p_hospital_id, p_slug, btrim(p_name_bn), btrim(p_name_en),
        btrim(p_description_bn), btrim(p_description_en), p_is_active
      )
      returning * into saved_item;
    else
      update public.checklist_items
      set slug = p_slug,
          name_bn = btrim(p_name_bn),
          name_en = btrim(p_name_en),
          description_bn = btrim(p_description_bn),
          description_en = btrim(p_description_en),
          is_active = p_is_active
      where item_id = p_item_id
        and hospital_id = p_hospital_id
      returning * into saved_item;
    end if;
  exception
    when unique_violation then
      get stacked diagnostics violated_constraint = constraint_name;

      if violated_constraint = 'checklist_items_hospital_slug_unique' then
        raise exception using
          errcode = 'P0001', message = 'CHECKLIST_ITEM_SLUG_CONFLICT';
      end if;

      raise;
  end;

  next_value := jsonb_build_object(
    'item_id', saved_item.item_id,
    'hospital_id', saved_item.hospital_id,
    'slug', saved_item.slug,
    'name_bn', saved_item.name_bn,
    'name_en', saved_item.name_en,
    'description_bn', saved_item.description_bn,
    'description_en', saved_item.description_en,
    'is_active', saved_item.is_active,
    'revision', saved_item.revision
  );

  insert into sebapath_private.checklist_item_audit_log (
    actor_user_id, hospital_id, item_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, saved_item.item_id, previous_value, next_value
  );

  return next_value;
end;
$$;

revoke all on function public.save_staff_checklist_item(
  uuid, uuid, text, text, text, text, text, boolean, bigint
)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_checklist_item(
  uuid, uuid, text, text, text, text, text, boolean, bigint
)
to authenticated;

revoke insert, update, delete, truncate on table public.checklist_items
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
  where attrelid = 'public.checklist_items'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.checklist_items
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.checklist_items', 'INSERT')
      or has_any_column_privilege(role_name, 'public.checklist_items', 'UPDATE')
      or has_table_privilege(role_name, 'public.checklist_items', 'DELETE')
      or has_table_privilege(role_name, 'public.checklist_items', 'TRUNCATE')
    then
      raise exception 'Direct checklist item writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
