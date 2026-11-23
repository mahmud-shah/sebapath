begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.hospital_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  previous_value jsonb,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index hospital_audit_hospital_time_idx
on sebapath_private.hospital_audit_log (hospital_id, occurred_at desc);

alter table sebapath_private.hospital_audit_log enable row level security;

revoke all on table sebapath_private.hospital_audit_log
from public, anon, authenticated, service_role;

create function sebapath_private.hospital_value(hospital public.hospitals)
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'hospital_id', hospital.hospital_id,
    'slug', hospital.slug,
    'name_bn', hospital.name_bn,
    'name_en', hospital.name_en,
    'helpline', hospital.helpline,
    'helpline_verified_at', hospital.helpline_verified_at,
    'map_latitude', hospital.map_latitude,
    'map_longitude', hospital.map_longitude,
    'map_target_type', hospital.map_target_type,
    'map_verified_at', hospital.map_verified_at,
    'is_demo', hospital.is_demo,
    'is_active', hospital.is_active,
    'revision', hospital.revision
  );
$$;

revoke all on function sebapath_private.hospital_value(public.hospitals)
from public, anon, authenticated, service_role;

create function public.save_staff_hospital(
  p_hospital_id uuid,
  p_slug text,
  p_name_bn text,
  p_name_en text,
  p_helpline text,
  p_helpline_verified boolean,
  p_map_latitude numeric,
  p_map_longitude numeric,
  p_map_target_type text,
  p_map_verified_at timestamptz,
  p_is_demo boolean,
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
  previous_hospital public.hospitals%rowtype;
  saved_hospital public.hospitals%rowtype;
  helpline_value text;
  verified_at timestamptz;
  previous_value jsonb;
  next_value jsonb;
  violated_constraint text;
  text_value text;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_slug is null
    or char_length(p_slug) not between 2 and 80
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_helpline_verified is null
    or p_is_demo is null
    or p_is_active is null
    or (p_hospital_id is null and p_expected_revision is not null)
    or (
      p_hospital_id is not null
      and (
        p_expected_revision is null
        or p_expected_revision not between 0 and 9007199254740991
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_HOSPITAL_CHANGE';
  end if;

  foreach text_value in array array[p_name_bn, p_name_en] loop
    if text_value is null
      or char_length(btrim(text_value)) not between 1 and 200
    then
      raise exception using
        errcode = '22023', message = 'INVALID_HOSPITAL_CHANGE';
    end if;
  end loop;

  helpline_value := btrim(p_helpline);

  if (
      helpline_value is not null
      and char_length(helpline_value) not between 1 and 40
    )
    or (helpline_value is null and p_helpline_verified)
  then
    raise exception using
      errcode = '22023', message = 'INVALID_HOSPITAL_CHANGE';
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
      or p_map_target_type not in ('hospital', 'entrance')
      or not isfinite(p_map_verified_at)
    then
      raise exception using
        errcode = '22023', message = 'INVALID_HOSPITAL_CHANGE';
    end if;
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

  -- The caller may have been revoked while waiting for the lock.
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is not null then
    select *
    into previous_hospital
    from public.hospitals
    where hospital_id = p_hospital_id
    for update;

    if not found then
      raise exception using
        errcode = '22023', message = 'HOSPITAL_NOT_FOUND';
    end if;

    if previous_hospital.revision <> p_expected_revision then
      raise exception using
        errcode = 'P0001', message = 'HOSPITAL_CHANGE_CONFLICT';
    end if;

    previous_value := sebapath_private.hospital_value(previous_hospital);
  end if;

  if p_helpline_verified then
    verified_at := clock_timestamp();
  elsif helpline_value is null then
    verified_at := null;
  elsif p_hospital_id is not null
    and previous_hospital.helpline = helpline_value
  then
    verified_at := previous_hospital.helpline_verified_at;
  else
    -- A new or changed helpline must be verified before it is shown.
    raise exception using
      errcode = '22023', message = 'INVALID_HOSPITAL_CHANGE';
  end if;

  if p_hospital_id is not null
    and previous_hospital.slug = p_slug
    and previous_hospital.name_bn = btrim(p_name_bn)
    and previous_hospital.name_en = btrim(p_name_en)
    and previous_hospital.helpline is not distinct from helpline_value
    and previous_hospital.helpline_verified_at is not distinct from verified_at
    and previous_hospital.map_latitude is not distinct from p_map_latitude
    and previous_hospital.map_longitude is not distinct from p_map_longitude
    and previous_hospital.map_target_type is not distinct from p_map_target_type
    and previous_hospital.map_verified_at is not distinct from p_map_verified_at
    and previous_hospital.is_demo = p_is_demo
    and previous_hospital.is_active = p_is_active
  then
    return previous_value;
  end if;

  if p_hospital_id is not null
    and previous_hospital.revision >= 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'HOSPITAL_REVISION_LIMIT';
  end if;

  begin
    if p_hospital_id is null then
      insert into public.hospitals (
        slug, name_bn, name_en, helpline, helpline_verified_at,
        map_latitude, map_longitude, map_target_type, map_verified_at,
        is_demo, is_active
      )
      values (
        p_slug, btrim(p_name_bn), btrim(p_name_en),
        helpline_value, verified_at,
        p_map_latitude, p_map_longitude, p_map_target_type, p_map_verified_at,
        p_is_demo, p_is_active
      )
      returning * into saved_hospital;
    else
      update public.hospitals
      set slug = p_slug,
          name_bn = btrim(p_name_bn),
          name_en = btrim(p_name_en),
          helpline = helpline_value,
          helpline_verified_at = verified_at,
          map_latitude = p_map_latitude,
          map_longitude = p_map_longitude,
          map_target_type = p_map_target_type,
          map_verified_at = p_map_verified_at,
          is_demo = p_is_demo,
          is_active = p_is_active
      where hospital_id = p_hospital_id
      returning * into saved_hospital;
    end if;
  exception
    when unique_violation then
      get stacked diagnostics violated_constraint = constraint_name;

      if violated_constraint = 'hospitals_slug_key' then
        raise exception using
          errcode = 'P0001', message = 'HOSPITAL_SLUG_CONFLICT';
      end if;

      raise;
  end;

  next_value := sebapath_private.hospital_value(saved_hospital);

  insert into sebapath_private.hospital_audit_log (
    actor_user_id, hospital_id, previous_value, next_value
  )
  values (
    actor_id, saved_hospital.hospital_id, previous_value, next_value
  );

  return next_value;
end;
$$;

revoke all on function public.save_staff_hospital(
  uuid, text, text, text, text, boolean,
  numeric, numeric, text, timestamptz, boolean, boolean, bigint
)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_hospital(
  uuid, text, text, text, text, boolean,
  numeric, numeric, text, timestamptz, boolean, boolean, bigint
)
to authenticated;

revoke insert, update, delete, truncate on table public.hospitals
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
  where attrelid = 'public.hospitals'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.hospitals
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.hospitals', 'INSERT')
      or has_any_column_privilege(role_name, 'public.hospitals', 'UPDATE')
      or has_table_privilege(role_name, 'public.hospitals', 'DELETE')
      or has_table_privilege(role_name, 'public.hospitals', 'TRUNCATE')
    then
      raise exception 'Direct hospital writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
