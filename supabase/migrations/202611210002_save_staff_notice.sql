begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.notice_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  notice_id uuid not null,
  previous_value jsonb,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index notice_audit_hospital_time_idx
on sebapath_private.notice_audit_log (hospital_id, occurred_at desc);

create index notice_audit_notice_time_idx
on sebapath_private.notice_audit_log (notice_id, occurred_at desc);

alter table sebapath_private.notice_audit_log enable row level security;

revoke all on table sebapath_private.notice_audit_log
from public, anon, authenticated, service_role;

create function sebapath_private.notice_value(p_notice public.notices)
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'notice_id', p_notice.notice_id,
    'hospital_id', p_notice.hospital_id,
    'test_id', p_notice.test_id,
    'room_id', p_notice.room_id,
    'title_bn', p_notice.title_bn,
    'title_en', p_notice.title_en,
    'message_bn', p_notice.message_bn,
    'message_en', p_notice.message_en,
    'notice_type', p_notice.notice_type,
    'starts_at', p_notice.starts_at,
    'ends_at', p_notice.ends_at,
    'is_active', p_notice.is_active,
    'revision', p_notice.revision
  );
$$;

revoke all on function sebapath_private.notice_value(public.notices)
from public, anon, authenticated, service_role;

create function public.save_staff_notice(
  p_hospital_id uuid,
  p_notice_id uuid,
  p_test_id uuid,
  p_room_id uuid,
  p_title_bn text,
  p_title_en text,
  p_message_bn text,
  p_message_en text,
  p_notice_type text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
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
  effective_starts_at timestamptz;
  previous_notice public.notices%rowtype;
  saved_notice public.notices%rowtype;
  previous_value jsonb;
  next_value jsonb;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_title_bn is null
    or char_length(btrim(p_title_bn)) not between 1 and 240
    or p_title_en is null
    or char_length(btrim(p_title_en)) not between 1 and 240
    or p_message_bn is null
    or char_length(btrim(p_message_bn)) not between 1 and 3000
    or p_message_en is null
    or char_length(btrim(p_message_en)) not between 1 and 3000
    or p_notice_type is null
    or p_notice_type not in (
      'general', 'service_unavailable', 'schedule_change', 'relocation'
    )
    or p_is_active is null
    or (p_notice_id is null and p_expected_revision is not null)
    or (
      p_notice_id is not null
      and (
        p_expected_revision is null
        or p_expected_revision not between 0 and 9007199254740991
      )
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_NOTICE_CHANGE';
  end if;

  -- A missing start means the time of this request by the database clock,
  -- the same clock that decides when patients can see the notice.
  effective_starts_at := coalesce(p_starts_at, now());

  if p_ends_at is not null and p_ends_at <= effective_starts_at then
    raise exception using
      errcode = '22023', message = 'INVALID_NOTICE_CHANGE';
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

  if p_test_id is not null then
    perform 1
    from public.tests
    where test_id = p_test_id
      and hospital_id = p_hospital_id
    for key share;

    if not found then
      raise exception using
        errcode = '22023', message = 'TEST_NOT_FOUND';
    end if;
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

  if p_notice_id is not null then
    select *
    into previous_notice
    from public.notices
    where notice_id = p_notice_id
      and hospital_id = p_hospital_id
    for update;

    if not found then
      raise exception using
        errcode = '22023', message = 'NOTICE_NOT_FOUND';
    end if;

    if previous_notice.revision <> p_expected_revision then
      raise exception using
        errcode = 'P0001', message = 'NOTICE_CHANGE_CONFLICT';
    end if;

    previous_value := sebapath_private.notice_value(previous_notice);

    if previous_notice.test_id is not distinct from p_test_id
      and previous_notice.room_id is not distinct from p_room_id
      and previous_notice.title_bn = btrim(p_title_bn)
      and previous_notice.title_en = btrim(p_title_en)
      and previous_notice.message_bn = btrim(p_message_bn)
      and previous_notice.message_en = btrim(p_message_en)
      and previous_notice.notice_type = p_notice_type
      and previous_notice.starts_at = effective_starts_at
      and previous_notice.ends_at is not distinct from p_ends_at
      and previous_notice.is_active = p_is_active
    then
      return previous_value;
    end if;

    if previous_notice.revision >= 9007199254740991 then
      raise exception using
        errcode = '22023', message = 'NOTICE_REVISION_LIMIT';
    end if;

    update public.notices
    set test_id = p_test_id,
        room_id = p_room_id,
        title_bn = btrim(p_title_bn),
        title_en = btrim(p_title_en),
        message_bn = btrim(p_message_bn),
        message_en = btrim(p_message_en),
        notice_type = p_notice_type,
        starts_at = effective_starts_at,
        ends_at = p_ends_at,
        is_active = p_is_active
    where notice_id = p_notice_id
      and hospital_id = p_hospital_id
    returning * into saved_notice;
  else
    insert into public.notices (
      hospital_id, test_id, room_id, title_bn, title_en, message_bn, message_en,
      notice_type, starts_at, ends_at, is_active
    )
    values (
      p_hospital_id, p_test_id, p_room_id, btrim(p_title_bn), btrim(p_title_en),
      btrim(p_message_bn), btrim(p_message_en), p_notice_type,
      effective_starts_at, p_ends_at, p_is_active
    )
    returning * into saved_notice;
  end if;

  next_value := sebapath_private.notice_value(saved_notice);

  insert into sebapath_private.notice_audit_log (
    actor_user_id, hospital_id, notice_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, saved_notice.notice_id, previous_value, next_value
  );

  return next_value;
end;
$$;

revoke all on function public.save_staff_notice(
  uuid, uuid, uuid, uuid, text, text, text, text, text,
  timestamptz, timestamptz, boolean, bigint
)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_notice(
  uuid, uuid, uuid, uuid, text, text, text, text, text,
  timestamptz, timestamptz, boolean, bigint
)
to authenticated;

revoke insert, update, delete, truncate on table public.notices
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
  where attrelid = 'public.notices'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.notices
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.notices', 'INSERT')
      or has_any_column_privilege(role_name, 'public.notices', 'UPDATE')
      or has_table_privilege(role_name, 'public.notices', 'DELETE')
      or has_table_privilege(role_name, 'public.notices', 'TRUNCATE')
    then
      raise exception 'Direct notice writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
