do $test$
declare
  test_hospital_id uuid := gen_random_uuid();
  test_room_id uuid := gen_random_uuid();
  actual_revision bigint;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert not has_function_privilege(
    'anon',
    'sebapath_private.set_room_revision()',
    'execute'
  ), 'Anonymous users must not execute the revision function directly.';

  assert not has_function_privilege(
    'authenticated',
    'sebapath_private.set_room_revision()',
    'execute'
  ), 'Authenticated users must not execute the revision function directly.';

  assert not has_function_privilege(
    'service_role',
    'sebapath_private.set_room_revision()',
    'execute'
  ), 'The service role must not execute the revision function directly.';

  begin
    insert into public.hospitals (
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_demo,
      is_active
    )
    values (
      test_hospital_id,
      'room-revision-' || test_hospital_id::text,
      'পরীক্ষামূলক হাসপাতাল',
      'Room Revision Test Hospital',
      true,
      false
    );

    insert into public.rooms (
      room_id,
      hospital_id,
      slug,
      name_bn,
      name_en,
      building_name_bn,
      building_name_en,
      floor_number,
      floor_label_bn,
      floor_label_en,
      room_number,
      is_active,
      revision
    )
    values (
      test_room_id,
      test_hospital_id,
      'revision-test-room',
      'পরীক্ষামূলক কক্ষ',
      'Revision Test Room',
      'পরীক্ষামূলক ভবন',
      'Test Building',
      0,
      'নিচতলা',
      'Ground floor',
      'R-01',
      true,
      99
    )
    returning revision into actual_revision;

    assert actual_revision = 0,
      'A new room must start at revision zero.';

    update public.rooms
    set name_en = 'Updated Test Room'
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 1,
      'Editing a room must increment its revision.';

    update public.rooms
    set is_active = false
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 2,
      'Deactivating a room must increment its revision.';

    update public.rooms
    set name_bn = 'হালনাগাদ পরীক্ষামূলক কক্ষ',
        revision = 0
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 3,
      'An update must not reset the revision.';

    update public.rooms
    set revision = 999
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 4,
      'An update must not supply an arbitrary revision.';

    update public.rooms
    set name_en = name_en
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 5,
      'Every physical update must increment the revision.';

    update public.rooms
    set is_active = true
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 6,
      'Reactivating a room must increment its revision.';

    update public.rooms
    set map_latitude = 23.725000,
        map_longitude = 90.398000,
        map_target_type = 'building',
        map_verified_at = clock_timestamp()
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 7,
      'Updating map details must increment the revision.';

    begin
      update public.rooms
      set map_verified_at = null
      where room_id = test_room_id;

      raise exception 'FAIL: incomplete map verification was accepted.';
    exception
      when check_violation then
        null;
    end;

    select revision
    into actual_revision
    from public.rooms
    where room_id = test_room_id;

    assert actual_revision = 7,
      'A failed update must not advance the stored revision.';

    assert exists (
      select 1
      from public.rooms
      where room_id = test_room_id
        and map_verified_at is not null
    ), 'A failed update must preserve the existing map verification.';

    update public.rooms
    set map_latitude = null,
        map_longitude = null,
        map_target_type = null,
        map_verified_at = null
    where room_id = test_room_id
    returning revision into actual_revision;

    assert actual_revision = 8,
      'Clearing map details must increment the revision.';

    completed := true;

    -- Roll back all fixtures after successful assertions.
    raise exception using
      errcode = 'ZX001',
      message = 'ROOM_REVISION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'ROOM_REVISION_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

  assert not exists (
    select 1
    from public.rooms
    where room_id = test_room_id
  ), 'The test room must have been rolled back.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = test_hospital_id
  ), 'The test hospital must have been rolled back.';

  raise notice
    'PASS: room revision initialization, increments, map constraint and cleanup checks';
end;
$test$;