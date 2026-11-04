do $test$
declare
  removed bigint;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;
  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Run this test at READ COMMITTED isolation.';
  end if;
  assert (
    select conflict_observed and conflict_passed and revocation_observed and revocation_passed
    from sebapath_private.department_save_race_fixture
  ), 'Both concurrent-request scenarios must pass before cleanup.';
  assert (
    select revision = 1 and name_en = 'Winning department'
      and hospital_id = '91000000-0000-4000-8000-000000000981'
    from public.departments where department_id = '92000000-0000-4000-8000-000000000981'
  ), 'Unexpected final department state.';
  assert (
    select not is_active and revision = 1 from public.hospital_admins
    where hospital_id = '91000000-0000-4000-8000-000000000981' and user_id = '99000000-0000-4000-8000-000000000981'
  ), 'The test administrator must remain revoked.';
  assert (
    select count(*) = 1 from sebapath_private.department_audit_log
    where department_id = '92000000-0000-4000-8000-000000000981'
      and actor_user_id = '99000000-0000-4000-8000-000000000981'
      and previous_value ->> 'revision' = '0'
      and next_value ->> 'revision' = '1'
      and next_value ->> 'name_en' = 'Winning department'
  ), 'The winning edit audit is missing or incorrect.';
  assert (
    select count(*) = 1 from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000981' and target_user_id = '99000000-0000-4000-8000-000000000981'
      and actor_user_id = '99000000-0000-4000-8000-000000000982' and previous_active and not next_active
      and previous_revision = 0 and next_revision = 1
  ), 'The revocation audit is missing or incorrect.';

  delete from sebapath_private.department_audit_log
  where hospital_id = '91000000-0000-4000-8000-000000000981' and department_id = '92000000-0000-4000-8000-000000000981';
  get diagnostics removed = row_count;
  assert removed = 1, 'Unexpected department audit count during cleanup.';
  delete from sebapath_private.hospital_admin_audit_log
  where hospital_id = '91000000-0000-4000-8000-000000000981' and target_user_id = '99000000-0000-4000-8000-000000000981';
  get diagnostics removed = row_count;
  assert removed = 1, 'Unexpected assignment audit count during cleanup.';
  delete from public.hospital_admins
  where hospital_id = '91000000-0000-4000-8000-000000000981' and user_id = '99000000-0000-4000-8000-000000000981';
  delete from sebapath_private.super_admins where user_id = '99000000-0000-4000-8000-000000000982';
  delete from public.departments
  where department_id = '92000000-0000-4000-8000-000000000981' and hospital_id = '91000000-0000-4000-8000-000000000981';
  delete from public.hospitals
  where hospital_id = '91000000-0000-4000-8000-000000000981' and slug = 'department-save-race-981' and is_demo;
  get diagnostics removed = row_count;
  assert removed = 1, 'The fixture hospital could not be removed.';
  delete from auth.users
  where (id = '99000000-0000-4000-8000-000000000981' and email = 'department-race-admin-981@example.invalid')
     or (id = '99000000-0000-4000-8000-000000000982' and email = 'department-race-super-982@example.invalid');
  get diagnostics removed = row_count;
  assert removed = 2, 'Both fixture accounts must be removed.';

  assert not exists (select 1 from public.departments where department_id = '92000000-0000-4000-8000-000000000981'),
    'The fixture department remains.';
  assert not exists (select 1 from public.hospital_admins where user_id = '99000000-0000-4000-8000-000000000981'),
    'The fixture hospital membership remains.';
  assert not exists (select 1 from sebapath_private.super_admins where user_id = '99000000-0000-4000-8000-000000000982'),
    'The fixture Super Admin membership remains.';
  drop table sebapath_private.department_save_race_fixture;
  raise notice 'PASS: both department race scenarios verified and fixtures removed';
end;
$test$;
