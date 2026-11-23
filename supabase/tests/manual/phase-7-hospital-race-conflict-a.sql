do $test$
declare
  result jsonb;
  deadline timestamptz;
  observed boolean := false;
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
  perform set_config('application_name', 'sebapath-hospital-conflict-a', true);
  perform set_config('request.jwt.claim.sub', '99000000-0000-4000-8000-000000000993', true);
  perform set_config('request.jwt.claims',
    '{"role":"authenticated","sub":"99000000-0000-4000-8000-000000000993","aal":"aal2"}', true);
  execute 'set local role authenticated';
  result := public.save_staff_hospital(
      '91000000-0000-4000-8000-000000000993', 'hospital-save-race-993',
      'পরীক্ষামূলক হাসপাতাল', 'Winning hospital', null, false,
      null, null, null, null, true, false, 0
    );
  assert result ->> 'revision' = '1', 'Expected the first revision.';
  execute 'reset role';

  deadline := clock_timestamp() + interval '45 seconds';
  loop
    perform pg_stat_clear_snapshot();
    select exists (
      select 1 from pg_stat_activity as waiter
      where waiter.datname = current_database()
        and waiter.application_name = 'sebapath-hospital-conflict-b'
        and waiter.pid <> pg_backend_pid()
        and pg_backend_pid() = any(pg_blocking_pids(waiter.pid))
    ) into observed;
    exit when observed;
    if clock_timestamp() >= deadline then
      raise exception 'Session B did not block behind Session A. This scenario did not pass; run the pair again.';
    end if;
    perform pg_sleep(0.05);
  end loop;

  update sebapath_private.hospital_save_race_fixture set conflict_observed = true where singleton;
  raise notice 'PASS: conflict Session A observed the waiting save and will now commit';
end;
$test$;
