do $test$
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
  assert (select conflict_passed and not revocation_observed and not revocation_passed from sebapath_private.test_save_race_fixture),
    'Finish the conflict scenario before running revocation.';
  perform pg_stat_clear_snapshot();
  assert exists (
    select 1 from pg_stat_activity
    where datname = current_database()
      and application_name = 'sebapath-test-revocation-a'
      and state = 'active'
      and pid <> pg_backend_pid()
  ), 'Start Session A in another SQL Editor tab before running Session B.';

  perform set_config('application_name', 'sebapath-test-revocation-b', true);
  perform set_config('request.jwt.claim.sub', '99000000-0000-4000-8000-000000000991', true);
  perform set_config('request.jwt.claims',
    '{"role":"authenticated","sub":"99000000-0000-4000-8000-000000000991","aal":"aal2"}', true);
  execute 'set local role authenticated';
  assert public.get_staff_access() ->> 'role' = 'hospital-admin',
    'The waiting caller must initially have hospital access.';
  assert (
    select revision = 1 from public.tests
    where test_id = '94000000-0000-4000-8000-000000000991'
  ), 'Session B must start before Session A commits.';

  begin
    perform public.save_staff_test(
      '91000000-0000-4000-8000-000000000991', '94000000-0000-4000-8000-000000000991',
      '92000000-0000-4000-8000-000000000991', null, null, 'test-save-race',
      'পরীক্ষামূলক পরীক্ষা', 'Unauthorized pending edit',
      'পরীক্ষামূলক ব্যাখ্যা', 'Race explanation',
      null, null, null, null, null, null,
      null, null, null,
      null, null, null, false,
      true, 1
    );
    raise exception 'FAIL: the waiting save was accepted.';
  exception
    when sqlstate '42501' then
      assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
  end;
  execute 'reset role';

  assert (select revocation_observed from sebapath_private.test_save_race_fixture),
    'Session A did not confirm that this request waited on its lock.';
  assert (
    select revision = 1 and name_en = 'Winning test'
    from public.tests where test_id = '94000000-0000-4000-8000-000000000991'
  ), 'The rejected save changed the test.';
  assert (
    select count(*) = 1 from sebapath_private.test_audit_log
    where test_id = '94000000-0000-4000-8000-000000000991'
  ), 'Only the winning save may create an audit record.';

  update sebapath_private.test_save_race_fixture set revocation_passed = true where singleton;
  raise notice 'PASS: pending save rejected with HOSPITAL_ACCESS_REQUIRED';
end;
$test$;
