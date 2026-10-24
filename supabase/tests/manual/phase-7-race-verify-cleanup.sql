begin;

set local plpgsql.check_asserts = on;

do $$
begin
  assert current_user = 'postgres',
    'Run verification and cleanup as postgres.';

  assert not exists (
    select 1
    from pg_stat_activity
    where datname = current_database()
      and application_name = 'sebapath-super-admin-race-a'
      and pid <> pg_backend_pid()
      and xact_start is not null
  ), 'Session A has not finished.';

  assert (
    select count(*)
    from sebapath_private.super_admins
  ) = 2, 'Unexpected registry contents; inspect before cleanup.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000721'
      and is_active = false
      and revision = 1
  ), 'Session A did not commit the expected membership state.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000722'
      and is_active = true
      and revision = 0
  ), 'Session B did not preserve the remaining active membership.';

  assert (
    select count(*)
    from sebapath_private.super_admin_audit_log
    where actor_user_id in (
      '99000000-0000-4000-8000-000000000721',
      '99000000-0000-4000-8000-000000000722'
    )
    or target_user_id in (
      '99000000-0000-4000-8000-000000000721',
      '99000000-0000-4000-8000-000000000722'
    )
  ) = 1, 'Exactly one test role-change event should have committed.';

  assert exists (
    select 1
    from sebapath_private.super_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000721'
      and target_user_id = '99000000-0000-4000-8000-000000000721'
      and previous_active = true
      and next_active = false
      and previous_revision = 0
      and next_revision = 1
  ), 'The committed audit event is incorrect.';
end;
$$;

delete from sebapath_private.super_admin_audit_log
where actor_user_id = '99000000-0000-4000-8000-000000000721'
  and target_user_id = '99000000-0000-4000-8000-000000000721';

delete from sebapath_private.super_admins
where user_id in (
  '99000000-0000-4000-8000-000000000721',
  '99000000-0000-4000-8000-000000000722'
);

delete from auth.users
where id in (
  '99000000-0000-4000-8000-000000000721',
  '99000000-0000-4000-8000-000000000722'
);

do $$
begin
  assert not exists (
    select 1 from sebapath_private.super_admins
  ), 'The temporary memberships were not removed.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000721',
      '99000000-0000-4000-8000-000000000722'
    )
  ), 'The temporary Auth users were not removed.';
end;
$$;

commit;

select 'PASS: committed state verified; concurrency fixtures removed' as result;