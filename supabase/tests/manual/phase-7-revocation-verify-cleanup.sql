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
      and application_name in (
        'sebapath-revocation-a',
        'sebapath-revocation-b'
      )
      and pid <> pg_backend_pid()
      and xact_start is not null
  ), 'A test session has not finished.';

  assert (
    select count(*)
    from sebapath_private.super_admins
  ) = 2, 'Unexpected registry contents; inspect before cleanup.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000731'
      and is_active = true
      and revision = 0
  ), 'Session A should remain active and unchanged.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000732'
      and is_active = false
      and revision = 1
  ), 'Session B should be revoked at revision one.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000733'
  ), 'The rejected request must not create a membership.';

  assert (
    select count(*)
    from sebapath_private.super_admin_audit_log
    where actor_user_id in (
      '99000000-0000-4000-8000-000000000731',
      '99000000-0000-4000-8000-000000000732',
      '99000000-0000-4000-8000-000000000733'
    )
    or target_user_id in (
      '99000000-0000-4000-8000-000000000731',
      '99000000-0000-4000-8000-000000000732',
      '99000000-0000-4000-8000-000000000733'
    )
  ) = 1, 'Only the revocation event should have committed.';

  assert exists (
    select 1
    from sebapath_private.super_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000731'
      and target_user_id = '99000000-0000-4000-8000-000000000732'
      and previous_active = true
      and next_active = false
      and previous_revision = 0
      and next_revision = 1
  ), 'The revocation audit event is incorrect.';
end;
$$;

delete from sebapath_private.super_admin_audit_log
where actor_user_id = '99000000-0000-4000-8000-000000000731'
  and target_user_id = '99000000-0000-4000-8000-000000000732';

delete from sebapath_private.super_admins
where user_id in (
  '99000000-0000-4000-8000-000000000731',
  '99000000-0000-4000-8000-000000000732'
);

delete from auth.users
where id in (
  '99000000-0000-4000-8000-000000000731',
  '99000000-0000-4000-8000-000000000732',
  '99000000-0000-4000-8000-000000000733'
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
      '99000000-0000-4000-8000-000000000731',
      '99000000-0000-4000-8000-000000000732',
      '99000000-0000-4000-8000-000000000733'
    )
  ), 'The temporary Auth users were not removed.';
end;
$$;

commit;

select 'PASS: revocation state verified; test fixtures removed' as result;