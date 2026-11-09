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
  assert to_regclass('sebapath_private.room_save_race_fixture') is null,
    'Race fixtures already exist. Do not repeat setup.';
  assert not exists (select 1 from auth.users where id in ('99000000-0000-4000-8000-000000000971', '99000000-0000-4000-8000-000000000972')),
    'A fixture account ID is already in use.';
  assert not exists (select 1 from public.hospitals where hospital_id = '91000000-0000-4000-8000-000000000971'),
    'The fixture hospital ID is already in use.';
  assert not exists (select 1 from public.rooms where room_id = '92000000-0000-4000-8000-000000000971'),
    'The fixture room ID is already in use.';
  assert not exists (
    select 1 from sebapath_private.room_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000971' or room_id = '92000000-0000-4000-8000-000000000971'
  ), 'Historical room audit records use a fixture ID.';
  assert not exists (
    select 1 from sebapath_private.hospital_admin_audit_log
    where hospital_id = '91000000-0000-4000-8000-000000000971' or target_user_id in ('99000000-0000-4000-8000-000000000971', '99000000-0000-4000-8000-000000000972')
  ), 'Historical assignment audit records use a fixture ID.';

  create table sebapath_private.room_save_race_fixture (
    singleton boolean primary key default true check (singleton),
    conflict_observed boolean not null default false,
    conflict_passed boolean not null default false,
    revocation_observed boolean not null default false,
    revocation_passed boolean not null default false
  );
  alter table sebapath_private.room_save_race_fixture enable row level security;
  revoke all on table sebapath_private.room_save_race_fixture from public, anon, authenticated, service_role;
  insert into sebapath_private.room_save_race_fixture (singleton) values (true);

  insert into auth.users (id, email, email_confirmed_at, is_anonymous)
  values
    ('99000000-0000-4000-8000-000000000971', 'room-race-admin-971@example.invalid', now(), false),
    ('99000000-0000-4000-8000-000000000972', 'room-race-super-972@example.invalid', now(), false);
  insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
  values ('91000000-0000-4000-8000-000000000971', 'room-save-race-971', 'পরীক্ষামূলক হাসপাতাল',
    'Room save race fixture', true, false);
  insert into public.rooms (
    room_id, hospital_id, slug, name_bn, name_en,
    building_name_bn, building_name_en,
    floor_number, floor_label_bn, floor_label_en, room_number
  )
  values (
    '92000000-0000-4000-8000-000000000971',
    '91000000-0000-4000-8000-000000000971',
    'room-save-race',
    'পরীক্ষামূলক কক্ষ', 'Original room',
    'পরীক্ষামূলক ভবন', 'Test Building',
    0, 'নিচতলা', 'Ground floor', 'R-01'
  );
  insert into public.hospital_admins (hospital_id, user_id, is_active)
  values ('91000000-0000-4000-8000-000000000971', '99000000-0000-4000-8000-000000000971', true);
  insert into sebapath_private.super_admins (user_id, is_active)
  values ('99000000-0000-4000-8000-000000000972', true);

  raise notice 'PASS: isolated room race fixtures created';
end;
$test$;
