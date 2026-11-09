begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.room_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  room_id uuid not null,
  previous_value jsonb,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index room_audit_hospital_time_idx
on sebapath_private.room_audit_log (hospital_id, occurred_at desc);

create index room_audit_room_time_idx
on sebapath_private.room_audit_log (room_id, occurred_at desc);

alter table sebapath_private.room_audit_log enable row level security;

revoke all on table sebapath_private.room_audit_log
from public, anon, authenticated, service_role;

create function public.save_staff_room(
  p_hospital_id uuid,
  p_room_id uuid,
  p_department_id uuid,
  p_slug text,
  p_name_bn text,
  p_name_en text,
  p_building_name_bn text,
  p_building_name_en text,
  p_floor_number integer,
  p_floor_label_bn text,
  p_floor_label_en text,
  p_room_number text,
  p_landmark_bn text,
  p_landmark_en text,
  p_directions_bn text,
  p_directions_en text,
  p_is_active boolean,
  p_map_latitude numeric,
  p_map_longitude numeric,
  p_map_target_type text,
  p_map_verified_at timestamptz,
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
  previous_room public.rooms%rowtype;
  saved_room public.rooms%rowtype;
  desired_value jsonb;
  previous_value jsonb;
  next_value jsonb;
  violated_constraint text;
  text_value text;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_slug is null
    or char_length(p_slug) not between 2 and 80
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_floor_number is null
    or p_floor_number not between -32768 and 32767
    or p_is_active is null
    or (p_room_id is null and p_expected_revision is not null)
    or (
      p_room_id is not null
      and (
        p_expected_revision is null
        or p_expected_revision not between 0 and 9007199254740991
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_ROOM_CHANGE';
  end if;

  foreach text_value in array array[
    p_name_bn, p_name_en, p_building_name_bn, p_building_name_en
  ] loop
    if text_value is null
      or char_length(btrim(text_value)) not between 1 and 160
    then
      raise exception using
        errcode = '22023', message = 'INVALID_ROOM_CHANGE';
    end if;
  end loop;

  foreach text_value in array array[
    p_floor_label_bn, p_floor_label_en
  ] loop
    if text_value is null
      or char_length(btrim(text_value)) not between 1 and 80
    then
      raise exception using
        errcode = '22023', message = 'INVALID_ROOM_CHANGE';
    end if;
  end loop;

  if p_room_number is null
    or char_length(btrim(p_room_number)) not between 1 and 40
    or (p_landmark_bn is null) <> (p_landmark_en is null)
    or (
      p_landmark_bn is not null
      and (
        char_length(btrim(p_landmark_bn)) not between 1 and 500
        or char_length(btrim(p_landmark_en)) not between 1 and 500
      )
    )
    or (p_directions_bn is null) <> (p_directions_en is null)
    or (
      p_directions_bn is not null
      and (
        char_length(btrim(p_directions_bn)) not between 1 and 2000
        or char_length(btrim(p_directions_en)) not between 1 and 2000
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_ROOM_CHANGE';
  end if;

  if p_map_latitude is not null
    or p_map_longitude is not null
    or p_map_target_type is not null
    or p_map_verified_at is not null
  then
    if p_map_latitude is null
      or p_map_longitude is null
      or p_map_target_type is null
      or p_map_verified_at is null
      or p_map_latitude not between -90 and 90
      or p_map_longitude not between -180 and 180
      or p_map_latitude <> round(p_map_latitude, 6)
      or p_map_longitude <> round(p_map_longitude, 6)
      or p_map_target_type not in ('building', 'entrance')
      or not isfinite(p_map_verified_at)
    then
      raise exception using
        errcode = '22023', message = 'INVALID_ROOM_CHANGE';
    end if;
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

  if p_department_id is not null then
    perform 1
    from public.departments
    where department_id = p_department_id
      and hospital_id = p_hospital_id
    for key share;

    if not found then
      raise exception using
        errcode = '22023', message = 'DEPARTMENT_NOT_FOUND';
    end if;
  end if;

  desired_value := jsonb_build_object(
    'hospital_id', p_hospital_id,
    'department_id', p_department_id,
    'slug', p_slug,
    'name_bn', btrim(p_name_bn),
    'name_en', btrim(p_name_en),
    'building_name_bn', btrim(p_building_name_bn),
    'building_name_en', btrim(p_building_name_en),
    'floor_number', p_floor_number,
    'floor_label_bn', btrim(p_floor_label_bn),
    'floor_label_en', btrim(p_floor_label_en),
    'room_number', btrim(p_room_number),
    'landmark_bn', btrim(p_landmark_bn),
    'landmark_en', btrim(p_landmark_en),
    'directions_bn', btrim(p_directions_bn),
    'directions_en', btrim(p_directions_en),
    'is_active', p_is_active,
    'map_latitude', p_map_latitude,
    'map_longitude', p_map_longitude,
    'map_target_type', p_map_target_type,
    'map_verified_at', p_map_verified_at
  );

  if p_room_id is not null then
    select *
    into previous_room
    from public.rooms
    where room_id = p_room_id
      and hospital_id = p_hospital_id
    for update;

    if not found then
      raise exception using
        errcode = '22023', message = 'ROOM_NOT_FOUND';
    end if;

    if previous_room.revision <> p_expected_revision then
      raise exception using
        errcode = 'P0001', message = 'ROOM_CHANGE_CONFLICT';
    end if;

    previous_value := jsonb_build_object(
      'room_id', previous_room.room_id,
      'hospital_id', previous_room.hospital_id,
      'department_id', previous_room.department_id,
      'slug', previous_room.slug,
      'name_bn', previous_room.name_bn,
      'name_en', previous_room.name_en,
      'building_name_bn', previous_room.building_name_bn,
      'building_name_en', previous_room.building_name_en,
      'floor_number', previous_room.floor_number,
      'floor_label_bn', previous_room.floor_label_bn,
      'floor_label_en', previous_room.floor_label_en,
      'room_number', previous_room.room_number,
      'landmark_bn', previous_room.landmark_bn,
      'landmark_en', previous_room.landmark_en,
      'directions_bn', previous_room.directions_bn,
      'directions_en', previous_room.directions_en,
      'is_active', previous_room.is_active,
      'map_latitude', previous_room.map_latitude,
      'map_longitude', previous_room.map_longitude,
      'map_target_type', previous_room.map_target_type,
      'map_verified_at', previous_room.map_verified_at,
      'revision', previous_room.revision
    );

    if previous_value - 'room_id' - 'revision' = desired_value then
      return previous_value;
    end if;

    if previous_room.revision >= 9007199254740991 then
      raise exception using
        errcode = '22023', message = 'ROOM_REVISION_LIMIT';
    end if;
  end if;

  begin
    if p_room_id is null then
      insert into public.rooms (
        hospital_id, department_id, slug, name_bn, name_en,
        building_name_bn, building_name_en,
        floor_number, floor_label_bn, floor_label_en, room_number,
        landmark_bn, landmark_en, directions_bn, directions_en,
        is_active, map_latitude, map_longitude,
        map_target_type, map_verified_at
      )
      values (
        p_hospital_id, p_department_id, p_slug,
        btrim(p_name_bn), btrim(p_name_en),
        btrim(p_building_name_bn), btrim(p_building_name_en),
        p_floor_number, btrim(p_floor_label_bn), btrim(p_floor_label_en),
        btrim(p_room_number),
        btrim(p_landmark_bn), btrim(p_landmark_en),
        btrim(p_directions_bn), btrim(p_directions_en),
        p_is_active, p_map_latitude, p_map_longitude,
        p_map_target_type, p_map_verified_at
      )
      returning * into saved_room;
    else
      update public.rooms
      set department_id = p_department_id,
          slug = p_slug,
          name_bn = btrim(p_name_bn),
          name_en = btrim(p_name_en),
          building_name_bn = btrim(p_building_name_bn),
          building_name_en = btrim(p_building_name_en),
          floor_number = p_floor_number,
          floor_label_bn = btrim(p_floor_label_bn),
          floor_label_en = btrim(p_floor_label_en),
          room_number = btrim(p_room_number),
          landmark_bn = btrim(p_landmark_bn),
          landmark_en = btrim(p_landmark_en),
          directions_bn = btrim(p_directions_bn),
          directions_en = btrim(p_directions_en),
          is_active = p_is_active,
          map_latitude = p_map_latitude,
          map_longitude = p_map_longitude,
          map_target_type = p_map_target_type,
          map_verified_at = p_map_verified_at
      where room_id = p_room_id
        and hospital_id = p_hospital_id
      returning * into saved_room;
    end if;
  exception
    when unique_violation then
      get stacked diagnostics violated_constraint = constraint_name;

      if violated_constraint = 'rooms_hospital_slug_unique' then
        raise exception using
          errcode = 'P0001', message = 'ROOM_SLUG_CONFLICT';
      end if;

      raise;
  end;

  next_value := desired_value || jsonb_build_object(
    'room_id', saved_room.room_id,
    'revision', saved_room.revision
  );

  insert into sebapath_private.room_audit_log (
    actor_user_id, hospital_id, room_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, saved_room.room_id, previous_value, next_value
  );

  return next_value;
end;
$$;

revoke all on function public.save_staff_room(
  uuid, uuid, uuid, text, text, text, text, text,
  integer, text, text, text, text, text, text, text,
  boolean, numeric, numeric, text, timestamptz, bigint
)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_room(
  uuid, uuid, uuid, text, text, text, text, text,
  integer, text, text, text, text, text, text, text,
  boolean, numeric, numeric, text, timestamptz, bigint
)
to authenticated;

revoke insert, update, delete, truncate on table public.rooms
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
  where attrelid = 'public.rooms'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.rooms
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.rooms', 'INSERT')
      or has_any_column_privilege(role_name, 'public.rooms', 'UPDATE')
      or has_table_privilege(role_name, 'public.rooms', 'DELETE')
      or has_table_privilege(role_name, 'public.rooms', 'TRUNCATE')
    then
      raise exception 'Direct room writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;