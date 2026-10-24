begin;

set local plpgsql.check_asserts = on;

-- All fixtures and changes in this test are rolled back.
-- Run through the Supabase SQL Editor as postgres.

do $$
begin
  assert current_user = 'postgres',
    'Run this test as postgres.';

  assert exists (
    select 1
    from public.hospitals
    where hospital_id = '10000000-0000-4000-8000-000000000001'
      and is_active = true
      and is_demo = true
  ), 'The active demo hospital fixture is required.';

  assert not exists (
    select 1
    from auth.users
    where id = '99000000-0000-4000-8000-000000000701'
  ), 'The temporary test user ID is already in use.';
end;
$$;

insert into auth.users (id)
values ('99000000-0000-4000-8000-000000000701');

insert into public.hospital_admins (
  hospital_id,
  user_id,
  is_active
)
values (
  '10000000-0000-4000-8000-000000000001',
  '99000000-0000-4000-8000-000000000701',
  true
);

set local role authenticated;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000701';

-- Missing assurance level must not grant administrator access.
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000701","role":"authenticated"}';

do $$
begin
  assert sebapath_private.is_hospital_admin(
    '10000000-0000-4000-8000-000000000001'
  ) is false, 'Missing AAL must deny administrator access.';
end;
$$;

-- Password-only authentication must not grant administrator access.
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000701","role":"authenticated","aal":"aal1"}';

do $$
begin
  assert sebapath_private.is_hospital_admin(
    '10000000-0000-4000-8000-000000000001'
  ) is false, 'AAL1 must deny administrator access.';

  assert not exists (
    select 1 from public.broker_reports
  ), 'AAL1 must not expose private reports.';

  assert exists (
    select 1
    from public.hospitals
    where hospital_id = '10000000-0000-4000-8000-000000000001'
  ), 'Public hospital browsing must still work at AAL1.';
end;
$$;

-- MFA permits access only to the assigned hospital.
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000701","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_hospital_admin(
    '10000000-0000-4000-8000-000000000001'
  ) is true, 'Active membership with AAL2 must be recognized.';

  assert sebapath_private.is_hospital_admin(
    '10000000-0000-4000-8000-000000000002'
  ) is false, 'AAL2 must not grant unassigned hospital access.';

  assert sebapath_private.is_hospital_admin(null) is false,
    'A null hospital must not grant access.';
end;
$$;

-- Revoking membership must deny access even with the same AAL2 claims.
reset role;

update public.hospital_admins
set is_active = false
where hospital_id = '10000000-0000-4000-8000-000000000001'
  and user_id = '99000000-0000-4000-8000-000000000701';

set local role authenticated;

do $$
begin
  assert sebapath_private.is_hospital_admin(
    '10000000-0000-4000-8000-000000000001'
  ) is false, 'Inactive membership must deny AAL2 access.';
end;
$$;

-- Anonymous public browsing remains available.
reset role;
set local role anon;
set local request.jwt.claim.sub = '';
set local request.jwt.claims = '{"role":"anon"}';

do $$
begin
  assert exists (
    select 1
    from public.hospitals
    where hospital_id = '10000000-0000-4000-8000-000000000001'
  ), 'Anonymous public hospital browsing must remain available.';
end;
$$;

reset role;
rollback;

select 'PASS: hospital administrator MFA checks' as result;