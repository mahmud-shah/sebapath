begin;

set local plpgsql.check_asserts = on;

do $$
begin
  assert current_user = 'postgres',
    'Run this test as postgres.';

  assert not exists (
    select 1 from sebapath_private.super_admins
  ), 'Run this test before creating real Super Admin memberships.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000721',
      '99000000-0000-4000-8000-000000000722'
    )
  ), 'A concurrency-test user ID is already in use.';

  assert not exists (
    select 1
    from sebapath_private.super_admin_audit_log
    where actor_user_id in (
      '99000000-0000-4000-8000-000000000721',
      '99000000-0000-4000-8000-000000000722'
    )
    or target_user_id in (
      '99000000-0000-4000-8000-000000000721',
      '99000000-0000-4000-8000-000000000722'
    )
  ), 'Previous concurrency-test audit records need review.';
end;
$$;

insert into auth.users (id)
values
  ('99000000-0000-4000-8000-000000000721'),
  ('99000000-0000-4000-8000-000000000722');

insert into sebapath_private.super_admins (user_id)
values
  ('99000000-0000-4000-8000-000000000721'),
  ('99000000-0000-4000-8000-000000000722');

commit;

select 'READY: concurrency fixtures created' as result;