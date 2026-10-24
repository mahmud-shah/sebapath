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
        'sebapath-assignment-race-a',
        'sebapath-assignment-race-b'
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
    where user_id = '99000000-0000-4000-8000-000000000781'
      and is_active = true
      and revision = 0
  ), 'Session A should remain active and unchanged.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000782'
      and is_active = false
      and revision = 1
  ), 'Session B should be revoked at revision one.';

  assert not exists (
    select 1
    from public.hospital_admins
    where hospital_id = '91000000-0000-4000-8000-000000000781'
  ), 'The rejected assignment created a hospital membership.';

  assert not exists (
    select 1
    from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000781'
  ), 'The rejected assignment created a success audit event.';

  assert (
    select count(*)
    from sebapath_private.super_admin_audit_log
    where actor_user_id in (
      '99000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000782'
    )
    or target_user_id in (
      '99000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000782'
    )
  ) = 1, 'Exactly one Super Admin revocation event should exist.';

  assert exists (
    select 1
    from sebapath_private.super_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000781'
      and target_user_id = '99000000-0000-4000-8000-000000000782'
      and previous_active = true
      and next_active = false
      and previous_revision = 0
      and next_revision = 1
  ), 'The revocation audit event is incorrect.';
end;
$$;

delete from sebapath_private.super_admin_audit_log
where actor_user_id = '99000000-0000-4000-8000-000000000781'
  and target_user_id = '99000000-0000-4000-8000-000000000782';

delete from sebapath_private.super_admins
where user_id in (
  '99000000-0000-4000-8000-000000000781',
  '99000000-0000-4000-8000-000000000782'
);

delete from public.hospitals
where hospital_id = '91000000-0000-4000-8000-000000000781';

delete from auth.users
where id in (
  '99000000-0000-4000-8000-000000000781',
  '99000000-0000-4000-8000-000000000782',
  '99000000-0000-4000-8000-000000000783'
);

do $$
begin
  assert not exists (
    select 1 from sebapath_private.super_admins
  ), 'Temporary Super Admin memberships remain.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = '91000000-0000-4000-8000-000000000781'
  ), 'The temporary hospital remains.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000782',
      '99000000-0000-4000-8000-000000000783'
    )
  ), 'Temporary Auth accounts remain.';
end;
$$;

commit;

select 'PASS: rejected assignment verified; test fixtures removed'
  as result;