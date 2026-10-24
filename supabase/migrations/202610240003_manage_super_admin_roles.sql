begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

alter table sebapath_private.super_admins
  add column revision bigint not null default 0,
  add constraint super_admins_revision_valid
    check (revision >= 0);

create table sebapath_private.admin_role_lock (
  singleton boolean primary key default true check (singleton),
  revision bigint not null default 0 check (revision >= 0)
);

insert into sebapath_private.admin_role_lock (singleton)
values (true);

create table sebapath_private.super_admin_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  target_user_id uuid not null,
  previous_active boolean,
  next_active boolean not null,
  previous_revision bigint,
  next_revision bigint not null,
  occurred_at timestamptz not null default clock_timestamp(),

  constraint super_admin_audit_transition_valid check (
    (
      previous_active is null
      and previous_revision is null
      and next_active = true
      and next_revision = 0
    )
    or
    (
      previous_active is not null
      and previous_revision is not null
      and previous_revision >= 0
      and next_active <> previous_active
      and next_revision = previous_revision + 1
    )
  )
);

create index super_admin_audit_target_time_idx
on sebapath_private.super_admin_audit_log (
  target_user_id,
  occurred_at desc
);

alter table sebapath_private.admin_role_lock
enable row level security;

alter table sebapath_private.super_admin_audit_log
enable row level security;

revoke all on table
  sebapath_private.admin_role_lock,
  sebapath_private.super_admin_audit_log
from public, anon, authenticated, service_role;

create function public.set_super_admin_status(
  p_user_id uuid,
  p_is_active boolean,
  p_expected_revision bigint
)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  actor_id uuid;
  previous_active boolean;
  previous_revision bigint;
  next_revision bigint;
  membership_exists boolean;
begin
  if not sebapath_private.is_super_admin() then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_user_id is null
    or p_is_active is null
    or p_expected_revision < 0
  then
    raise exception using
      errcode = '22023',
      message = 'INVALID_ROLE_CHANGE';
  end if;

  -- A write serializes role changes and detects stale transaction snapshots.
  update sebapath_private.admin_role_lock
  set revision = revision + 1
  where singleton = true;

  if not found then
    raise exception using
      errcode = '55000',
      message = 'ROLE_LOCK_UNAVAILABLE';
  end if;

  -- The caller may have been revoked while waiting for the lock.
  if not sebapath_private.is_super_admin() then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  actor_id := auth.uid();

  select membership.is_active, membership.revision
  into previous_active, previous_revision
  from sebapath_private.super_admins as membership
  where membership.user_id = p_user_id;

  membership_exists := found;

  if membership_exists then
    if p_expected_revision is distinct from previous_revision then
      raise exception using
        errcode = 'P0001',
        message = 'ROLE_CHANGE_CONFLICT';
    end if;

    if previous_active = p_is_active then
      return previous_revision;
    end if;

    if not p_is_active and not exists (
      select 1
      from sebapath_private.super_admins
      where is_active = true
        and user_id <> p_user_id
    ) then
      raise exception using
        errcode = 'P0001',
        message = 'LAST_SUPER_ADMIN';
    end if;

    next_revision := previous_revision + 1;

    update sebapath_private.super_admins
    set
      is_active = p_is_active,
      revision = next_revision
    where user_id = p_user_id;
  else
    if p_expected_revision is not null then
      raise exception using
        errcode = 'P0001',
        message = 'ROLE_CHANGE_CONFLICT';
    end if;

    if not p_is_active then
      raise exception using
        errcode = '22023',
        message = 'SUPER_ADMIN_NOT_FOUND';
    end if;

    if not exists (
      select 1 from auth.users where id = p_user_id
    ) then
      raise exception using
        errcode = '22023',
        message = 'AUTH_USER_NOT_FOUND';
    end if;

    next_revision := 0;

    insert into sebapath_private.super_admins (
      user_id,
      is_active,
      revision
    )
    values (p_user_id, true, next_revision);
  end if;

  -- Keep historical actor IDs even if Auth accounts are later removed.
  insert into sebapath_private.super_admin_audit_log (
    actor_user_id,
    target_user_id,
    previous_active,
    next_active,
    previous_revision,
    next_revision
  )
  values (
    actor_id,
    p_user_id,
    previous_active,
    p_is_active,
    previous_revision,
    next_revision
  );

  return next_revision;
end;
$$;

revoke all on function
  public.set_super_admin_status(uuid, boolean, bigint)
from public, anon, authenticated, service_role;

grant execute on function
  public.set_super_admin_status(uuid, boolean, bigint)
to authenticated;

commit;