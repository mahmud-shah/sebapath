begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

-- A deletion is audited with the removed row as previous_value and no next_value.
alter table sebapath_private.hospital_audit_log alter column next_value drop not null;
alter table sebapath_private.department_audit_log alter column next_value drop not null;
alter table sebapath_private.room_audit_log alter column next_value drop not null;
alter table sebapath_private.test_audit_log alter column next_value drop not null;
alter table sebapath_private.checklist_item_audit_log alter column next_value drop not null;
alter table sebapath_private.notice_audit_log alter column next_value drop not null;

create function sebapath_private.begin_staff_deletion()
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  actor_id uuid;
begin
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

  return actor_id;
end;
$$;

revoke all on function sebapath_private.begin_staff_deletion()
from public, anon, authenticated, service_role;

create function sebapath_private.lock_staff_deletion_hospital(p_hospital_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id
  for key share;

  if not found then
    raise exception using
      errcode = '22023', message = 'HOSPITAL_NOT_FOUND';
  end if;
end;
$$;

revoke all on function sebapath_private.lock_staff_deletion_hospital(uuid)
from public, anon, authenticated, service_role;

create function public.delete_staff_hospital(
  p_hospital_id uuid,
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
  usage jsonb;
  previous_value jsonb;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_HOSPITAL_DELETION';
  end if;

  actor_id := sebapath_private.begin_staff_deletion();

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

  usage := jsonb_build_object(
    'departments',
    (select count(*) from public.departments where hospital_id = p_hospital_id),
    'rooms',
    (select count(*) from public.rooms where hospital_id = p_hospital_id),
    'tests',
    (select count(*) from public.tests where hospital_id = p_hospital_id),
    'checklist_items',
    (select count(*) from public.checklist_items where hospital_id = p_hospital_id),
    'notices',
    (select count(*) from public.notices where hospital_id = p_hospital_id),
    'broker_reports',
    (select count(*) from public.broker_reports where hospital_id = p_hospital_id),
    'admins',
    (
      select count(*)
      from public.hospital_admins
      where hospital_id = p_hospital_id
        and is_active
    ),
    'invites',
    (
      select count(*)
      from sebapath_private.staff_invites
      where hospital_id = p_hospital_id
        and status = 'pending'
        and expires_at > clock_timestamp()
    )
  );

  if exists (select 1 from jsonb_each(usage) where value::bigint > 0) then
    return jsonb_build_object('status', 'in-use', 'usage', usage);
  end if;

  previous_value := to_jsonb(previous_hospital) || jsonb_build_object(
    'removed_admins',
    (
      select coalesce(jsonb_agg(to_jsonb(membership)), '[]'::jsonb)
      from public.hospital_admins as membership
      where membership.hospital_id = p_hospital_id
    ),
    'closed_invites',
    (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'invite_id', invite.invite_id,
            'email', invite.email,
            'status', invite.status,
            'created_by', invite.created_by,
            'created_at', invite.created_at,
            'expires_at', invite.expires_at,
            'accepted_user_id', invite.accepted_user_id,
            'accepted_at', invite.accepted_at,
            'revoked_by', invite.revoked_by,
            'revoked_at', invite.revoked_at
          )
        ),
        '[]'::jsonb
      )
      from sebapath_private.staff_invites as invite
      where invite.hospital_id = p_hospital_id
    )
  );

  delete from public.hospital_admins
  where hospital_id = p_hospital_id;

  delete from sebapath_private.staff_invites
  where hospital_id = p_hospital_id;

  delete from public.hospitals
  where hospital_id = p_hospital_id;

  insert into sebapath_private.hospital_audit_log (
    actor_user_id, hospital_id, previous_value, next_value
  )
  values (actor_id, p_hospital_id, previous_value, null);

  return jsonb_build_object('status', 'deleted');
end;
$$;

create function public.delete_staff_department(
  p_hospital_id uuid,
  p_department_id uuid,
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
  previous_department public.departments%rowtype;
  usage jsonb;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null
    or p_department_id is null
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_DEPARTMENT_DELETION';
  end if;

  actor_id := sebapath_private.begin_staff_deletion();
  perform sebapath_private.lock_staff_deletion_hospital(p_hospital_id);

  select *
  into previous_department
  from public.departments
  where department_id = p_department_id
    and hospital_id = p_hospital_id
  for update;

  if not found then
    raise exception using
      errcode = '22023', message = 'DEPARTMENT_NOT_FOUND';
  end if;

  if previous_department.revision <> p_expected_revision then
    raise exception using
      errcode = 'P0001', message = 'DEPARTMENT_CHANGE_CONFLICT';
  end if;

  usage := jsonb_build_object(
    'rooms',
    (
      select count(*)
      from public.rooms
      where hospital_id = p_hospital_id
        and department_id = p_department_id
    ),
    'tests',
    (
      select count(*)
      from public.tests
      where hospital_id = p_hospital_id
        and department_id = p_department_id
    )
  );

  if exists (select 1 from jsonb_each(usage) where value::bigint > 0) then
    return jsonb_build_object('status', 'in-use', 'usage', usage);
  end if;

  delete from public.departments
  where department_id = p_department_id
    and hospital_id = p_hospital_id;

  insert into sebapath_private.department_audit_log (
    actor_user_id, hospital_id, department_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, p_department_id, to_jsonb(previous_department), null
  );

  return jsonb_build_object('status', 'deleted');
end;
$$;

create function public.delete_staff_room(
  p_hospital_id uuid,
  p_room_id uuid,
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
  usage jsonb;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null
    or p_room_id is null
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_ROOM_DELETION';
  end if;

  actor_id := sebapath_private.begin_staff_deletion();
  perform sebapath_private.lock_staff_deletion_hospital(p_hospital_id);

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

  usage := jsonb_build_object(
    'tests',
    (
      select count(*)
      from public.tests
      where hospital_id = p_hospital_id
        and (room_id = p_room_id or payment_room_id = p_room_id)
    ),
    'notices',
    (
      select count(*)
      from public.notices
      where hospital_id = p_hospital_id
        and room_id = p_room_id
    ),
    'broker_reports',
    (
      select count(*)
      from public.broker_reports
      where hospital_id = p_hospital_id
        and room_id = p_room_id
    )
  );

  if exists (select 1 from jsonb_each(usage) where value::bigint > 0) then
    return jsonb_build_object('status', 'in-use', 'usage', usage);
  end if;

  delete from public.rooms
  where room_id = p_room_id
    and hospital_id = p_hospital_id;

  insert into sebapath_private.room_audit_log (
    actor_user_id, hospital_id, room_id, previous_value, next_value
  )
  values (actor_id, p_hospital_id, p_room_id, to_jsonb(previous_room), null);

  return jsonb_build_object('status', 'deleted');
end;
$$;

create function public.delete_staff_test(
  p_hospital_id uuid,
  p_test_id uuid,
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
  usage jsonb;
  previous_value jsonb;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null
    or p_test_id is null
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_TEST_DELETION';
  end if;

  actor_id := sebapath_private.begin_staff_deletion();
  perform sebapath_private.lock_staff_deletion_hospital(p_hospital_id);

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

  usage := jsonb_build_object(
    'notices',
    (
      select count(*)
      from public.notices
      where hospital_id = p_hospital_id
        and test_id = p_test_id
    )
  );

  if exists (select 1 from jsonb_each(usage) where value::bigint > 0) then
    return jsonb_build_object('status', 'in-use', 'usage', usage);
  end if;

  -- Search names, preparation steps and checklist links belong to the test
  -- and are deleted with it, so they are kept in the audit record.
  previous_value := to_jsonb(previous_test) || jsonb_build_object(
    'aliases',
    (
      select coalesce(jsonb_agg(to_jsonb(alias)), '[]'::jsonb)
      from public.test_aliases as alias
      where alias.hospital_id = p_hospital_id
        and alias.test_id = p_test_id
    ),
    'preparations',
    (
      select coalesce(jsonb_agg(to_jsonb(preparation)), '[]'::jsonb)
      from public.test_preparations as preparation
      where preparation.hospital_id = p_hospital_id
        and preparation.test_id = p_test_id
    ),
    'checklist_items',
    (
      select coalesce(jsonb_agg(to_jsonb(link)), '[]'::jsonb)
      from public.test_checklist_items as link
      where link.hospital_id = p_hospital_id
        and link.test_id = p_test_id
    )
  );

  delete from public.tests
  where test_id = p_test_id
    and hospital_id = p_hospital_id;

  insert into sebapath_private.test_audit_log (
    actor_user_id, hospital_id, test_id, previous_value, next_value
  )
  values (actor_id, p_hospital_id, p_test_id, previous_value, null);

  return jsonb_build_object('status', 'deleted');
end;
$$;

create function public.delete_staff_checklist_item(
  p_hospital_id uuid,
  p_item_id uuid,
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
  usage jsonb;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null
    or p_item_id is null
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_CHECKLIST_ITEM_DELETION';
  end if;

  actor_id := sebapath_private.begin_staff_deletion();
  perform sebapath_private.lock_staff_deletion_hospital(p_hospital_id);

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

  usage := jsonb_build_object(
    'tests',
    (
      select count(*)
      from public.test_checklist_items
      where hospital_id = p_hospital_id
        and item_id = p_item_id
    )
  );

  if exists (select 1 from jsonb_each(usage) where value::bigint > 0) then
    return jsonb_build_object('status', 'in-use', 'usage', usage);
  end if;

  delete from public.checklist_items
  where item_id = p_item_id
    and hospital_id = p_hospital_id;

  insert into sebapath_private.checklist_item_audit_log (
    actor_user_id, hospital_id, item_id, previous_value, next_value
  )
  values (actor_id, p_hospital_id, p_item_id, to_jsonb(previous_item), null);

  return jsonb_build_object('status', 'deleted');
end;
$$;

create function public.delete_staff_notice(
  p_hospital_id uuid,
  p_notice_id uuid,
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
  previous_notice public.notices%rowtype;
begin
  if (public.get_staff_access() ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501', message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null
    or p_notice_id is null
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_NOTICE_DELETION';
  end if;

  actor_id := sebapath_private.begin_staff_deletion();
  perform sebapath_private.lock_staff_deletion_hospital(p_hospital_id);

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

  delete from public.notices
  where notice_id = p_notice_id
    and hospital_id = p_hospital_id;

  insert into sebapath_private.notice_audit_log (
    actor_user_id, hospital_id, notice_id, previous_value, next_value
  )
  values (actor_id, p_hospital_id, p_notice_id, to_jsonb(previous_notice), null);

  return jsonb_build_object('status', 'deleted');
end;
$$;

revoke all on function public.delete_staff_hospital(uuid, bigint)
from public, anon, authenticated, service_role;
revoke all on function public.delete_staff_department(uuid, uuid, bigint)
from public, anon, authenticated, service_role;
revoke all on function public.delete_staff_room(uuid, uuid, bigint)
from public, anon, authenticated, service_role;
revoke all on function public.delete_staff_test(uuid, uuid, bigint)
from public, anon, authenticated, service_role;
revoke all on function public.delete_staff_checklist_item(uuid, uuid, bigint)
from public, anon, authenticated, service_role;
revoke all on function public.delete_staff_notice(uuid, uuid, bigint)
from public, anon, authenticated, service_role;

grant execute on function public.delete_staff_hospital(uuid, bigint) to authenticated;
grant execute on function public.delete_staff_department(uuid, uuid, bigint) to authenticated;
grant execute on function public.delete_staff_room(uuid, uuid, bigint) to authenticated;
grant execute on function public.delete_staff_test(uuid, uuid, bigint) to authenticated;
grant execute on function public.delete_staff_checklist_item(uuid, uuid, bigint) to authenticated;
grant execute on function public.delete_staff_notice(uuid, uuid, bigint) to authenticated;

commit;
