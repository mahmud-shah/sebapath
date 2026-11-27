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
    from sebapath_private.report_save_race_fixture
  ), 'Both concurrent-request scenarios must pass before cleanup.';
  assert (
    select revision = 1 and status = 'reviewed'
    from public.broker_reports where report_id = '96000000-0000-4000-8000-000000000995'
  ), 'Unexpected final report state.';
  assert (
    select not is_active and revision = 1 from public.hospital_admins
    where hospital_id = '91000000-0000-4000-8000-000000000995' and user_id = '99000000-0000-4000-8000-000000000995'
  ), 'The test administrator must remain revoked.';
  assert (
    select count(*) = 1 from sebapath_private.broker_report_audit_log
    where report_id = '96000000-0000-4000-8000-000000000995' and actor_user_id = '99000000-0000-4000-8000-000000000995'
      and previous_status = 'new' and next_status = 'reviewed'
      and previous_revision = 0 and next_revision = 1
  ), 'The winning edit audit is missing or incorrect.';
  assert (
    select count(*) = 1 from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000995' and target_user_id = '99000000-0000-4000-8000-000000000995'
      and actor_user_id = '99000000-0000-4000-8000-000000000996' and previous_active and not next_active
      and previous_revision = 0 and next_revision = 1
  ), 'The revocation audit is missing or incorrect.';

  delete from sebapath_private.broker_report_audit_log where report_id = '96000000-0000-4000-8000-000000000995';
  get diagnostics removed = row_count;
  assert removed = 1, 'Unexpected report audit count during cleanup.';
  delete from sebapath_private.hospital_admin_audit_log
  where hospital_id = '91000000-0000-4000-8000-000000000995' and target_user_id = '99000000-0000-4000-8000-000000000995';
  get diagnostics removed = row_count;
  assert removed = 1, 'Unexpected assignment audit count during cleanup.';
  delete from public.hospital_admins where hospital_id = '91000000-0000-4000-8000-000000000995' and user_id = '99000000-0000-4000-8000-000000000995';
  delete from sebapath_private.super_admins where user_id = '99000000-0000-4000-8000-000000000996';
  delete from public.broker_reports where report_id = '96000000-0000-4000-8000-000000000995' and hospital_id = '91000000-0000-4000-8000-000000000995';
  get diagnostics removed = row_count;
  assert removed = 1, 'The fixture report could not be removed.';
  delete from public.hospitals
  where hospital_id = '91000000-0000-4000-8000-000000000995' and slug = 'report-save-race-995' and is_demo;
  get diagnostics removed = row_count;
  assert removed = 1, 'The fixture hospital could not be removed.';
  delete from auth.users
  where (id = '99000000-0000-4000-8000-000000000995' and email = 'report-race-admin-995@example.invalid')
     or (id = '99000000-0000-4000-8000-000000000996' and email = 'report-race-super-996@example.invalid');
  get diagnostics removed = row_count;
  assert removed = 2, 'Both fixture accounts must be removed.';

  drop table sebapath_private.report_save_race_fixture;
  raise notice 'PASS: both report race scenarios verified and fixtures removed';
end;
$test$;
