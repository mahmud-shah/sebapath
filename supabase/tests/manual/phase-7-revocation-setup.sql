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
      '99000000-0000-4000-8000-000000000731',
      '99000000-0000-4000-8000-000000000732',
      '99000000-0000-4000-8000-000000000733'
    )
  ), 'A revocation-test user ID is already in use.';

  assert not exists (
    select 1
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
  ), 'Previous revocation-test audit records need review.';
end;
$$;

insert into auth.users (id)
values
  ('99000000-0000-4000-8000-000000000731'),
  ('99000000-0000-4000-8000-000000000732'),
  ('99000000-0000-4000-8000-000000000733');

insert into sebapath_private.super_admins (user_id)
values
  ('99000000-0000-4000-8000-000000000731'),
  ('99000000-0000-4000-8000-000000000732');

commit;

select 'READY: revocation fixtures created' as result;