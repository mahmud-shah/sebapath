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
  assert to_regclass('sebapath_private.department_save_race_fixture') is null,
    'Race fixtures already exist. Do not repeat setup.';
  assert not exists (select 1 from auth.users where id in ('99000000-0000-4000-8000-000000000981', '99000000-0000-4000-8000-000000000982')),
    'A fixture account ID is already in use.';
  assert not exists (select 1 from public.hospitals where hospital_id = '91000000-0000-4000-8000-000000000981'),
    'The fixture hospital ID is already in use.';
  assert not exists (select 1 from public.departments where department_id = '92000000-0000-4000-8000-000000000981'),
    'The fixture department ID is already in use.';
  assert not exists (
    select 1 from sebapath_private.department_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000981' or department_id = '92000000-0000-4000-8000-000000000981'
  ), 'Historical department audit records use a fixture ID.';
  assert not exists (
    select 1 from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000981' or target_user_id in ('99000000-0000-4000-8000-000000000981', '99000000-0000-4000-8000-000000000982')
  ), 'Historical assignment audit records use a fixture ID.';

  create table sebapath_private.department_save_race_fixture (
    singleton boolean primary key default true check (singleton),
    conflict_observed boolean not null default false,
    conflict_passed boolean not null default false,
    revocation_observed boolean not null default false,
    revocation_passed boolean not null default false
  );
  alter table sebapath_private.department_save_race_fixture enable row level security;
  revoke all on table sebapath_private.department_save_race_fixture from public, anon, authenticated, service_role;
  insert into sebapath_private.department_save_race_fixture (singleton) values (true);

  insert into auth.users (id, email, email_confirmed_at, is_anonymous)
  values
    ('99000000-0000-4000-8000-000000000981', 'department-race-admin-981@example.invalid', now(), false),
    ('99000000-0000-4000-8000-000000000982', 'department-race-super-982@example.invalid', now(), false);
  insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo)
  values ('91000000-0000-4000-8000-000000000981', 'department-save-race-981', 'পরীক্ষামূলক হাসপাতাল',
    'Department save race fixture', true);
  insert into public.departments (department_id, hospital_id, slug, name_bn, name_en)
  values ('92000000-0000-4000-8000-000000000981', '91000000-0000-4000-8000-000000000981', 'department-save-race',
    'পরীক্ষামূলক বিভাগ', 'Original department');
  insert into public.hospital_admins (hospital_id, user_id, is_active)
  values ('91000000-0000-4000-8000-000000000981', '99000000-0000-4000-8000-000000000981', true);
  insert into sebapath_private.super_admins (user_id, is_active)
  values ('99000000-0000-4000-8000-000000000982', true);

  raise notice 'PASS: isolated department race fixtures created';
end;
$test$;
