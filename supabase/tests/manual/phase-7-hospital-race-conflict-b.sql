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
  assert (select not conflict_observed and not conflict_passed from sebapath_private.hospital_save_race_fixture),
    'The conflict scenario has already run.';
  perform pg_stat_clear_snapshot();
  assert exists (
    select 1 from pg_stat_activity
    where datname = current_database()
      and application_name = 'sebapath-hospital-conflict-a'
      and state = 'active'
      and pid <> pg_backend_pid()
  ), 'Start Session A in another SQL Editor tab before running Session B.';

  perform set_config('application_name', 'sebapath-hospital-conflict-b', true);
  perform set_config('request.jwt.claim.sub', '99000000-0000-4000-8000-000000000994', true);
  perform set_config('request.jwt.claims',
    '{"role":"authenticated","sub":"99000000-0000-4000-8000-000000000994","aal":"aal2"}', true);
  execute 'set local role authenticated';
  assert public.get_staff_access() ->> 'role' = 'super-admin',
    'The waiting caller must initially be a super admin.';
  assert (
    select revision = 0 from public.hospitals where hospital_id = '91000000-0000-4000-8000-000000000993'
  ), 'Session B must start before Session A commits.';

  begin
    perform public.save_staff_hospital(
      '91000000-0000-4000-8000-000000000993', 'hospital-save-race-993',
      'পরীক্ষামূলক হাসপাতাল', 'Losing hospital', null, false,
      null, null, null, null, true, false, 0
    );
    raise exception 'FAIL: the waiting save was accepted.';
  exception
    when sqlstate 'P0001' then
      assert sqlerrm = 'HOSPITAL_CHANGE_CONFLICT', 'Unexpected rejection: ' || sqlerrm;
  end;
  execute 'reset role';

  assert (select conflict_observed from sebapath_private.hospital_save_race_fixture),
    'Session A did not confirm that this request waited on its lock.';
  assert (
    select revision = 1 and name_en = 'Winning hospital'
    from public.hospitals where hospital_id = '91000000-0000-4000-8000-000000000993'
  ), 'The rejected save changed the hospital.';
  assert (
    select count(*) = 1 from sebapath_private.hospital_audit_log where hospital_id = '91000000-0000-4000-8000-000000000993'
  ), 'Only the winning save may create an audit record.';

  update sebapath_private.hospital_save_race_fixture set conflict_passed = true where singleton;
  raise notice 'PASS: pending save rejected with HOSPITAL_CHANGE_CONFLICT';
end;
$test$;
