begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.super_admin_bootstrap (
  singleton boolean primary key default true check (singleton),
  target_user_id uuid,
  completed_at timestamptz,
  executed_by name,
  session_identity name,

  constraint super_admin_bootstrap_completion_valid check (
    (
      target_user_id is null
      and completed_at is null
      and executed_by is null
      and session_identity is null
    )
    or
    (
      target_user_id is not null
      and completed_at is not null
      and executed_by is not null
      and session_identity is not null
    )
  )
);

insert into sebapath_private.super_admin_bootstrap (singleton)
values (true);

alter table sebapath_private.super_admin_bootstrap
enable row level security;

revoke all on table sebapath_private.super_admin_bootstrap
from public, anon, authenticated, service_role;

create function sebapath_private.bootstrap_super_admin(
  p_user_id uuid
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  completed_user_id uuid;
begin
  if current_user <> 'postgres' then
    raise exception using
      errcode = '42501',
      message = 'DATABASE_ADMIN_REQUIRED';
  end if;

  if p_user_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_BOOTSTRAP_USER';
  end if;

  update sebapath_private.admin_role_lock
  set revision = revision + 1
  where singleton = true;

  if not found then
    raise exception using
      errcode = '55000',
      message = 'ROLE_LOCK_UNAVAILABLE';
  end if;

  select target_user_id
  into completed_user_id
  from sebapath_private.super_admin_bootstrap
  where singleton = true;

  if not found then
    raise exception using
      errcode = '55000',
      message = 'BOOTSTRAP_STATE_UNAVAILABLE';
  end if;

  if completed_user_id is not null then
    raise exception using
      errcode = 'P0001',
      message = 'BOOTSTRAP_ALREADY_COMPLETED';
  end if;

  if exists (
    select 1 from sebapath_private.super_admins
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'SUPER_ADMIN_REGISTRY_NOT_EMPTY';
  end if;

  if exists (
    select 1 from sebapath_private.super_admin_audit_log
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'SUPER_ADMIN_HISTORY_EXISTS';
  end if;

  -- Lock the account against deletion or eligibility changes during bootstrap.
  perform 1
  from auth.users
  where id = p_user_id
    and email is not null
    and btrim(email) <> ''
    and email_confirmed_at is not null
    and email_confirmed_at <= clock_timestamp()
    and is_anonymous = false
    and deleted_at is null
    and (
      banned_until is null
      or banned_until <= clock_timestamp()
    )
  for update;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end if;

  insert into sebapath_private.super_admins (
    user_id,
    is_active,
    revision
  )
  values (p_user_id, true, 0);

  -- Preserve bootstrap history independently of the Auth account lifecycle.
  update sebapath_private.super_admin_bootstrap
  set
    target_user_id = p_user_id,
    completed_at = clock_timestamp(),
    executed_by = current_user,
    session_identity = session_user
  where singleton = true;

  return p_user_id;
end;
$$;

revoke all on function
  sebapath_private.bootstrap_super_admin(uuid)
from public, anon, authenticated, service_role;

commit;