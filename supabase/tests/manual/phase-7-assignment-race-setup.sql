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
      '99000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000782',
      '99000000-0000-4000-8000-000000000783'
    )
  ), 'An assignment-race user ID is already in use.';

  assert not exists (
    select 1
    from sebapath_private.super_admin_audit_log
    where actor_user_id in (
      '99000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000782'
    )
    or target_user_id in (
      '99000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000782'
    )
  ), 'Previous Super Admin test events need review.';

  assert not exists (
    select 1
    from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000781'
  ), 'Previous hospital assignment test events need review.';
end;
$$;

insert into auth.users (
  id,
  email,
  email_confirmed_at,
  is_anonymous
)
values
  (
    '99000000-0000-4000-8000-000000000781',
    'assignment-race-a@example.invalid',
    now(),
    false
  ),
  (
    '99000000-0000-4000-8000-000000000782',
    'assignment-race-b@example.invalid',
    now(),
    false
  ),
  (
    '99000000-0000-4000-8000-000000000783',
    'assignment-race-staff@example.invalid',
    now(),
    false
  );

insert into sebapath_private.super_admins (user_id)
values
  ('99000000-0000-4000-8000-000000000781'),
  ('99000000-0000-4000-8000-000000000782');

insert into public.hospitals (
  hospital_id,
  slug,
  name_bn,
  name_en,
  is_active,
  is_demo
)
values (
  '91000000-0000-4000-8000-000000000781',
  'phase-7-assignment-race',
  'পরীক্ষামূলক হাসপাতাল',
  'Assignment race hospital',
  false,
  true
);

commit;

select 'READY: assignment-race fixtures created' as result;