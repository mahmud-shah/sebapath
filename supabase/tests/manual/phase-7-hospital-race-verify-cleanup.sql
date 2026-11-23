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
    from sebapath_private.hospital_save_race_fixture
  ), 'Both concurrent-request scenarios must pass before cleanup.';
  assert (
    select revision = 1 and name_en = 'Winning hospital'
    from public.hospitals where hospital_id = '91000000-0000-4000-8000-000000000993'
  ), 'Unexpected final hospital state.';
  assert (
    select not is_active and revision = 1 from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000994'
  ), 'The second super admin must remain revoked.';
  assert (
    select count(*) = 1 from sebapath_private.hospital_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000993'
      and actor_user_id = '99000000-0000-4000-8000-000000000993'
      and previous_value ->> 'revision' = '0'
      and next_value ->> 'revision' = '1'
      and next_value ->> 'name_en' = 'Winning hospital'
  ), 'The winning edit audit is missing or incorrect.';
  assert (
    select count(*) = 1 from sebapath_private.super_admin_audit_log
    where target_user_id = '99000000-0000-4000-8000-000000000994' and actor_user_id = '99000000-0000-4000-8000-000000000993'
      and previous_active and not next_active
      and previous_revision = 0 and next_revision = 1
  ), 'The revocation audit is missing or incorrect.';

  delete from sebapath_private.hospital_audit_log where hospital_id = '91000000-0000-4000-8000-000000000993';
  get diagnostics removed = row_count;
  assert removed = 1, 'Unexpected hospital audit count during cleanup.';
  delete from sebapath_private.super_admin_audit_log where target_user_id = '99000000-0000-4000-8000-000000000994' and actor_user_id = '99000000-0000-4000-8000-000000000993';
  get diagnostics removed = row_count;
  assert removed = 1, 'Unexpected super admin audit count during cleanup.';
  delete from sebapath_private.super_admins where user_id in ('99000000-0000-4000-8000-000000000993', '99000000-0000-4000-8000-000000000994');
  get diagnostics removed = row_count;
  assert removed = 2, 'Both fixture super admin memberships must be removed.';
  delete from public.hospitals
  where hospital_id = '91000000-0000-4000-8000-000000000993' and slug = 'hospital-save-race-993' and is_demo;
  get diagnostics removed = row_count;
  assert removed = 1, 'The fixture hospital could not be removed.';
  delete from auth.users
  where (id = '99000000-0000-4000-8000-000000000993' and email = 'hospital-race-super-993@example.invalid')
     or (id = '99000000-0000-4000-8000-000000000994' and email = 'hospital-race-super-994@example.invalid');
  get diagnostics removed = row_count;
  assert removed = 2, 'Both fixture accounts must be removed.';

  drop table sebapath_private.hospital_save_race_fixture;
  raise notice 'PASS: both hospital race scenarios verified and fixtures removed';
end;
$test$;
