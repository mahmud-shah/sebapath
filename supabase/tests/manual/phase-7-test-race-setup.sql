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
  assert to_regclass('sebapath_private.test_save_race_fixture') is null,
    'Race fixtures already exist. Do not repeat setup.';
  assert not exists (select 1 from auth.users where id in ('99000000-0000-4000-8000-000000000991', '99000000-0000-4000-8000-000000000992')),
    'A fixture account ID is already in use.';
  assert not exists (select 1 from public.hospitals where hospital_id = '91000000-0000-4000-8000-000000000991'),
    'The fixture hospital ID is already in use.';
  assert not exists (select 1 from public.departments where department_id = '92000000-0000-4000-8000-000000000991')
    and not exists (select 1 from public.tests where test_id = '94000000-0000-4000-8000-000000000991'),
    'The fixture department or test ID is already in use.';
  assert not exists (
    select 1 from sebapath_private.test_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000991' or test_id = '94000000-0000-4000-8000-000000000991'
  ), 'Historical test audit records use a fixture ID.';
  assert not exists (
    select 1 from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000991' or target_user_id in ('99000000-0000-4000-8000-000000000991', '99000000-0000-4000-8000-000000000992')
  ), 'Historical assignment audit records use a fixture ID.';

  create table sebapath_private.test_save_race_fixture (
    singleton boolean primary key default true check (singleton),
    conflict_observed boolean not null default false,
    conflict_passed boolean not null default false,
    revocation_observed boolean not null default false,
    revocation_passed boolean not null default false
  );
  alter table sebapath_private.test_save_race_fixture enable row level security;
  revoke all on table sebapath_private.test_save_race_fixture from public, anon, authenticated, service_role;
  insert into sebapath_private.test_save_race_fixture (singleton) values (true);

  insert into auth.users (id, email, email_confirmed_at, is_anonymous)
  values
    ('99000000-0000-4000-8000-000000000991', 'test-race-admin-991@example.invalid', now(), false),
    ('99000000-0000-4000-8000-000000000992', 'test-race-super-992@example.invalid', now(), false);
  insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
  values ('91000000-0000-4000-8000-000000000991', 'test-save-race-991', 'পরীক্ষামূলক হাসপাতাল',
    'Test save race fixture', true, false);
  insert into public.departments (department_id, hospital_id, slug, name_bn, name_en)
  values ('92000000-0000-4000-8000-000000000991', '91000000-0000-4000-8000-000000000991',
    'race-department', 'পরীক্ষামূলক বিভাগ', 'Race department');
  insert into public.tests (
    test_id, hospital_id, department_id, slug, name_bn, name_en, explanation_bn, explanation_en
  )
  values (
    '94000000-0000-4000-8000-000000000991',
    '91000000-0000-4000-8000-000000000991',
    '92000000-0000-4000-8000-000000000991',
    'test-save-race',
    'পরীক্ষামূলক পরীক্ষা', 'Original test',
    'পরীক্ষামূলক ব্যাখ্যা', 'Race explanation'
  );
  insert into public.hospital_admins (hospital_id, user_id, is_active)
  values ('91000000-0000-4000-8000-000000000991', '99000000-0000-4000-8000-000000000991', true);
  insert into sebapath_private.super_admins (user_id, is_active)
  values ('99000000-0000-4000-8000-000000000992', true);

  raise notice 'PASS: isolated test race fixtures created';
end;
$test$;
