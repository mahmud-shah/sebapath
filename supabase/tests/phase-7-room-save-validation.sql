do $test$
declare
  admin_id uuid := gen_random_uuid();
  hospital_id_value uuid := gen_random_uuid();
  base_input jsonb;
  test_case jsonb;
  input_value jsonb;
  result jsonb;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  begin
    insert into auth.users (
      id, email, email_confirmed_at, is_anonymous
    )
    values (
      admin_id,
      admin_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (
      hospital_id, slug, name_bn, name_en, is_demo, is_active
    )
    values (
      hospital_id_value,
      'room-validation-' || hospital_id_value::text,
      'পরীক্ষামূলক হাসপাতাল',
      'Room Validation Hospital',
      true,
      false
    );

    insert into public.hospital_admins (
      hospital_id, user_id, is_active
    )
    values (hospital_id_value, admin_id, true);

    base_input := jsonb_build_object(
      'hospital_id', hospital_id_value,
      'room_id', null,
      'department_id', null,
      'slug', 'validation-room',
      'name_bn', 'কক্ষ',
      'name_en', 'Room',
      'building_name_bn', 'ভবন',
      'building_name_en', 'Building',
      'floor_number', 0,
      'floor_label_bn', 'নিচতলা',
      'floor_label_en', 'Ground floor',
      'room_number', 'R-01',
      'landmark_bn', null,
      'landmark_en', null,
      'directions_bn', null,
      'directions_en', null,
      'is_active', true,
      'map_latitude', null,
      'map_longitude', null,
      'map_target_type', null,
      'map_verified_at', null,
      'expected_revision', null
    );

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', admin_id,
        'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    for test_case in
      select value
      from jsonb_array_elements(
        jsonb_build_array(
          jsonb_build_object('hospital_id', null),
          jsonb_build_object('slug', null),
          jsonb_build_object('slug', ''),
          jsonb_build_object('slug', 'x'),
          jsonb_build_object('slug', 'Uppercase'),
          jsonb_build_object('slug', 'bad--slug'),
          jsonb_build_object('slug', '-bad'),
          jsonb_build_object('slug', 'bad-'),
          jsonb_build_object('slug', 'bad_slug'),
          jsonb_build_object('slug', 'bad slug'),
          jsonb_build_object('slug', repeat('x', 81)),
          jsonb_build_object('name_bn', null),
          jsonb_build_object('name_bn', '   '),
          jsonb_build_object('name_bn', repeat('ক', 161)),
          jsonb_build_object('name_en', null),
          jsonb_build_object('name_en', '   '),
          jsonb_build_object('name_en', repeat('x', 161)),
          jsonb_build_object('building_name_bn', null),
          jsonb_build_object('building_name_bn', '   '),
          jsonb_build_object('building_name_bn', repeat('ক', 161)),
          jsonb_build_object('building_name_en', null),
          jsonb_build_object('building_name_en', '   '),
          jsonb_build_object('building_name_en', repeat('x', 161)),
          jsonb_build_object('floor_number', null),
          jsonb_build_object('floor_number', -32769),
          jsonb_build_object('floor_number', 32768),
          jsonb_build_object('floor_label_bn', null),
          jsonb_build_object('floor_label_bn', '   '),
          jsonb_build_object('floor_label_bn', repeat('ক', 81)),
          jsonb_build_object('floor_label_en', null),
          jsonb_build_object('floor_label_en', '   '),
          jsonb_build_object('floor_label_en', repeat('x', 81)),
          jsonb_build_object('room_number', null),
          jsonb_build_object('room_number', '   '),
          jsonb_build_object('room_number', repeat('x', 41)),
          jsonb_build_object('landmark_bn', 'চিহ্ন'),
          jsonb_build_object('landmark_en', 'Landmark'),
          jsonb_build_object(
            'landmark_bn', '   ', 'landmark_en', 'Landmark'
          ),
          jsonb_build_object(
            'landmark_bn', 'চিহ্ন', 'landmark_en', '   '
          ),
          jsonb_build_object(
            'landmark_bn', repeat('ক', 501), 'landmark_en', 'Landmark'
          ),
          jsonb_build_object(
            'landmark_bn', 'চিহ্ন', 'landmark_en', repeat('x', 501)
          ),
          jsonb_build_object('directions_bn', 'নির্দেশনা'),
          jsonb_build_object('directions_en', 'Directions'),
          jsonb_build_object(
            'directions_bn', '   ', 'directions_en', 'Directions'
          ),
          jsonb_build_object(
            'directions_bn', 'নির্দেশনা', 'directions_en', '   '
          ),
          jsonb_build_object(
            'directions_bn', repeat('ক', 2001), 'directions_en', 'Directions'
          ),
          jsonb_build_object(
            'directions_bn', 'নির্দেশনা', 'directions_en', repeat('x', 2001)
          ),
          jsonb_build_object('is_active', null),
          jsonb_build_object('expected_revision', 0),
          jsonb_build_object('room_id', gen_random_uuid()),
          jsonb_build_object(
            'room_id', gen_random_uuid(), 'expected_revision', -1
          ),
          jsonb_build_object(
            'room_id', gen_random_uuid(),
            'expected_revision', 9007199254740992
          ),
          jsonb_build_object('map_latitude', 23.725),
          jsonb_build_object('map_longitude', 90.398),
          jsonb_build_object('map_target_type', 'building'),
          jsonb_build_object('map_verified_at', '2026-01-01T00:00:00Z'),
          jsonb_build_object(
            'map_latitude', 91,
            'map_longitude', 90,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', -91,
            'map_longitude', 90,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23,
            'map_longitude', 181,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23,
            'map_longitude', -181,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23.1234567,
            'map_longitude', 90,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23,
            'map_longitude', 90.1234567,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23,
            'map_longitude', 90,
            'map_target_type', 'hospital',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 'NaN',
            'map_longitude', 90,
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23,
            'map_longitude', 'Infinity',
            'map_target_type', 'building',
            'map_verified_at', '2026-01-01T00:00:00Z'
          ),
          jsonb_build_object(
            'map_latitude', 23,
            'map_longitude', 90,
            'map_target_type', 'building',
            'map_verified_at', 'infinity'
          )
        )
      )
    loop
      input_value := base_input || test_case;

      begin
        perform public.save_staff_room(
          (input_value ->> 'hospital_id')::uuid,
          (input_value ->> 'room_id')::uuid,
          (input_value ->> 'department_id')::uuid,
          input_value ->> 'slug',
          input_value ->> 'name_bn',
          input_value ->> 'name_en',
          input_value ->> 'building_name_bn',
          input_value ->> 'building_name_en',
          (input_value ->> 'floor_number')::integer,
          input_value ->> 'floor_label_bn',
          input_value ->> 'floor_label_en',
          input_value ->> 'room_number',
          input_value ->> 'landmark_bn',
          input_value ->> 'landmark_en',
          input_value ->> 'directions_bn',
          input_value ->> 'directions_en',
          (input_value ->> 'is_active')::boolean,
          (input_value ->> 'map_latitude')::numeric,
          (input_value ->> 'map_longitude')::numeric,
          input_value ->> 'map_target_type',
          (input_value ->> 'map_verified_at')::timestamptz,
          (input_value ->> 'expected_revision')::bigint
        );

        raise exception 'FAIL: invalid input accepted: %', test_case;
      exception
        when sqlstate '22023' then
          assert sqlerrm = 'INVALID_ROOM_CHANGE',
            'Unexpected rejection for ' || test_case::text || ': ' || sqlerrm;
      end;
    end loop;

    execute 'reset role';

    assert not exists (
      select 1 from public.rooms
      where hospital_id = hospital_id_value
    ), 'Invalid requests must not create rooms.';

    assert not exists (
      select 1 from sebapath_private.room_audit_log
      where hospital_id = hospital_id_value
    ), 'Invalid requests must not create audit records.';

    execute 'set local role authenticated';

    result := public.save_staff_room(
      hospital_id_value, null, null, 'valid-map-room',
      '  কক্ষ  ', '  Room  ', '  ভবন  ', '  Building  ',
      -1, '  নিচের তলা  ', '  Basement  ', '  B-01  ',
      '  চিহ্ন  ', '  Landmark  ',
      '  নির্দেশনা  ', '  Directions  ',
      false, 23.123456, 90.123456, 'entrance',
      '2026-01-01T00:00:00Z'::timestamptz, null
    );

    assert result ->> 'revision' = '0',
      'A valid new room must start at zero.';

    assert result ->> 'is_active' = 'false',
      'Creating an inactive room must be supported.';

    assert result ->> 'floor_number' = '-1',
      'A basement floor must be preserved.';

    assert result ->> 'building_name_bn' = 'ভবন'
      and result ->> 'building_name_en' = 'Building'
      and result ->> 'floor_label_bn' = 'নিচের তলা'
      and result ->> 'floor_label_en' = 'Basement'
      and result ->> 'room_number' = 'B-01'
      and result ->> 'landmark_bn' = 'চিহ্ন'
      and result ->> 'landmark_en' = 'Landmark'
      and result ->> 'directions_bn' = 'নির্দেশনা'
      and result ->> 'directions_en' = 'Directions',
      'Room text must be normalized consistently.';

    assert (result ->> 'map_latitude')::numeric = 23.123456
      and (result ->> 'map_longitude')::numeric = 90.123456
      and result ->> 'map_target_type' = 'entrance'
      and (result ->> 'map_verified_at')::timestamptz =
        '2026-01-01T00:00:00Z'::timestamptz,
      'Complete map values must be preserved.';

    execute 'reset role';

    assert exists (
      select 1
      from public.rooms
      where room_id = (result ->> 'room_id')::uuid
        and hospital_id = hospital_id_value
        and map_latitude = 23.123456
        and map_longitude = 90.123456
        and map_target_type = 'entrance'
        and map_verified_at = '2026-01-01T00:00:00Z'::timestamptz
        and revision = 0
        and not is_active
    ), 'The returned map and revision must match the stored room.';

    assert (
      select count(*) = 1
      from sebapath_private.room_audit_log
      where hospital_id = hospital_id_value
    ), 'Only the valid creation should be audited.';

    assert exists (
      select 1
      from sebapath_private.room_audit_log
      where hospital_id = hospital_id_value
        and actor_user_id = admin_id
        and previous_value is null
        and next_value = result
    ), 'The audit must match the successful response.';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROOM_VALIDATION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'ROOM_VALIDATION_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

  assert current_user = 'postgres',
    'The original database role must be restored.';

  assert not exists (
    select 1 from public.rooms where hospital_id = hospital_id_value
  ), 'Test rooms must be rolled back.';

  assert not exists (
    select 1 from sebapath_private.room_audit_log
    where hospital_id = hospital_id_value
  ), 'Test audit records must be rolled back.';

  assert not exists (
    select 1 from public.hospital_admins where user_id = admin_id
  ), 'The test membership must be rolled back.';

  assert not exists (
    select 1 from public.hospitals where hospital_id = hospital_id_value
  ), 'The test hospital must be rolled back.';

  assert not exists (
    select 1 from auth.users where id = admin_id
  ), 'The test account must be rolled back.';

  raise notice
    'PASS: room input validation, normalized values, map persistence and cleanup';
end;
$test$;