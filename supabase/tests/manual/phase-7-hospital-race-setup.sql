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
  assert to_regclass('sebapath_private.hospital_save_race_fixture') is null,
    'Race fixtures already exist. Do not repeat setup.';
  assert not exists (select 1 from auth.users where id in ('99000000-0000-4000-8000-000000000993', '99000000-0000-4000-8000-000000000994')),
    'A fixture account ID is already in use.';
  assert not exists (
    select 1 from public.hospitals
    where hospital_id = '91000000-0000-4000-8000-000000000993' or slug = 'hospital-save-race-993'
  ), 'The fixture hospital ID or slug is already in use.';
  assert not exists (
    select 1 from sebapath_private.hospital_audit_log where hospital_id = '91000000-0000-4000-8000-000000000993'
  ), 'Historical hospital audit records use a fixture ID.';
  assert not exists (
    select 1 from sebapath_private.super_admin_audit_log
    where target_user_id in ('99000000-0000-4000-8000-000000000993', '99000000-0000-4000-8000-000000000994') or actor_user_id in ('99000000-0000-4000-8000-000000000993', '99000000-0000-4000-8000-000000000994')
  ), 'Historical super admin audit records use a fixture ID.';

  create table sebapath_private.hospital_save_race_fixture (
    singleton boolean primary key default true check (singleton),
    conflict_observed boolean not null default false,
    conflict_passed boolean not null default false,
    revocation_observed boolean not null default false,
    revocation_passed boolean not null default false
  );
  alter table sebapath_private.hospital_save_race_fixture enable row level security;
  revoke all on table sebapath_private.hospital_save_race_fixture from public, anon, authenticated, service_role;
  insert into sebapath_private.hospital_save_race_fixture (singleton) values (true);

  insert into auth.users (id, email, email_confirmed_at, is_anonymous)
  values
    ('99000000-0000-4000-8000-000000000993', 'hospital-race-super-993@example.invalid', now(), false),
    ('99000000-0000-4000-8000-000000000994', 'hospital-race-super-994@example.invalid', now(), false);
  insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
  values ('91000000-0000-4000-8000-000000000993', 'hospital-save-race-993', 'পরীক্ষামূলক হাসপাতাল',
    'Original hospital', true, false);
  insert into sebapath_private.super_admins (user_id, is_active)
  values ('99000000-0000-4000-8000-000000000993', true), ('99000000-0000-4000-8000-000000000994', true);

  raise notice 'PASS: isolated hospital race fixtures created';
end;
$test$;
