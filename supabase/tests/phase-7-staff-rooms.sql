do $test$
declare
  test_user_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  department_id_a uuid := gen_random_uuid();
  room_a_id uuid := gen_random_uuid();
  inactive_room_id uuid := gen_random_uuid();
  room_b_id uuid := gen_random_uuid();
  listing jsonb;
  expected_rooms jsonb;
  expected_a jsonb;
  expected_b jsonb;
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
    'public.get_staff_rooms(uuid)',
    'execute'
  ), 'Anonymous users must not execute room listings.';

  assert not has_function_privilege(
    'service_role',
    'public.get_staff_rooms(uuid)',
    'execute'
  ), 'The service role must not execute room listings.';

  assert has_function_privilege(
    'authenticated',
    'public.get_staff_rooms(uuid)',
    'execute'
  ), 'Authenticated users must be able to request authorized listings.';

  assert not exists (
    select 1 from public.hospitals
    where hospital_id = missing_hospital_id
  ), 'The missing hospital fixture must not exist.';

  begin
    insert into auth.users (
      id, email, email_confirmed_at, is_anonymous
    )
    values (
      test_user_id,
      'room-listing-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (
      hospital_id, slug, name_bn, name_en, is_demo, is_active
    )
    values
      (
        hospital_a_id,
        'room-test-' || hospital_a_id::text,
        'পরীক্ষামূলক হাসপাতাল ক',
        'Room Test A',
        true,
        true
      ),
      (
        hospital_b_id,
        'room-test-' || hospital_b_id::text,
        'পরীক্ষামূলক হাসপাতাল খ',
        'Room Test B',
        true,
        true
      );

    insert into public.departments (
      department_id, hospital_id, slug, name_bn, name_en, is_active
    )
    values (
      department_id_a,
      hospital_a_id,
      'listing-department',
      'পরীক্ষা বিভাগ',
      'Listing Department',
      false
    );

    insert into public.rooms (
      room_id, hospital_id, department_id, slug,
      name_bn, name_en, building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number,
      is_active
    )
    values (
      room_b_id,
      hospital_b_id,
      null,
      'aa-room',
      'অন্য হাসপাতালের কক্ষ',
      'Hospital B Room',
      'প্রধান ভবন',
      'Main Building',
      0,
      'নিচতলা',
      'Ground Floor',
      'B-101',
      true
    );

    perform set_config(
      'request.jwt.claim.sub', test_user_id::text, true
    );

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', test_user_id,
        'aal', 'aal1'
      )::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_rooms(hospital_a_id);
      raise exception 'FAIL: aal1 access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED',
          'Room listings must require MFA.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', test_user_id,
        'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_rooms(hospital_a_id);
      raise exception 'FAIL: an unassigned account was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'MFA alone must not grant hospital access.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (
      hospital_id, user_id, is_active, revision
    )
    values (hospital_a_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_rooms(hospital_a_id) = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'rooms', '[]'::jsonb
    ), 'An authorized empty hospital must return an empty array.';

    begin
      perform public.get_staff_rooms(hospital_b_id);
      raise exception 'FAIL: an existing unassigned hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Hospital A access must not authorize Hospital B.';
    end;

    begin
      perform public.get_staff_rooms(missing_hospital_id);
      raise exception 'FAIL: an unassigned missing hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Authorization must precede hospital existence disclosure.';
    end;

    begin
      perform public.get_staff_rooms(null);
      raise exception 'FAIL: a null hospital ID was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID',
          'A null hospital ID must be rejected.';
    end;

    execute 'reset role';

    -- Insert in reverse slug order to verify deterministic sorting.
    insert into public.rooms (
      room_id, hospital_id, department_id, slug,
      name_bn, name_en, building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number,
      is_active
    )
    values (
      inactive_room_id,
      hospital_a_id,
      null,
      'zz-room',
      'নিষ্ক্রিয় কক্ষ',
      'Inactive Room',
      'দ্বিতীয় ভবন',
      'Second Building',
      1,
      'দ্বিতীয় তলা',
      'Second Floor',
      '201',
      false
    );

    insert into public.rooms (
      room_id, hospital_id, department_id, slug,
      name_bn, name_en, building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number,
      landmark_bn, landmark_en, directions_bn, directions_en,
      is_active, map_latitude, map_longitude,
      map_target_type, map_verified_at
    )
    values (
      room_a_id,
      hospital_a_id,
      department_id_a,
      'aa-room',
      'নমুনা সংগ্রহ কক্ষ',
      'Sample Room',
      'প্রধান ভবন',
      'Main Building',
      -1,
      'বেজমেন্ট',
      'Basement',
      'B-01',
      'প্রবেশদ্বারের পাশে',
      'Beside the entrance',
      'সোজা যান',
      'Go straight',
      true,
      23.725123,
      90.398456,
      'entrance',
      '2026-01-01T00:00:00.123456Z'::timestamptz
    );

    update public.rooms
    set name_en = 'Updated Sample Room'
    where room_id = room_a_id;

    -- Build expected JSON from an explicit projection of the stored fields.
    select jsonb_agg(to_jsonb(expected) order by expected.slug, expected.room_id)
    into expected_rooms
    from (
      select
        room_id, hospital_id, department_id, slug,
        name_bn, name_en, building_name_bn, building_name_en,
        floor_number, floor_label_bn, floor_label_en, room_number,
        landmark_bn, landmark_en, directions_bn, directions_en,
        is_active, map_latitude, map_longitude,
        map_target_type, map_verified_at, revision
      from public.rooms
      where hospital_id = hospital_a_id
    ) as expected;

    expected_a := jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'rooms', expected_rooms
    );

    select jsonb_agg(to_jsonb(expected) order by expected.slug, expected.room_id)
    into expected_rooms
    from (
      select
        room_id, hospital_id, department_id, slug,
        name_bn, name_en, building_name_bn, building_name_en,
        floor_number, floor_label_bn, floor_label_en, room_number,
        landmark_bn, landmark_en, directions_bn, directions_en,
        is_active, map_latitude, map_longitude,
        map_target_type, map_verified_at, revision
      from public.rooms
      where hospital_id = hospital_b_id
    ) as expected;

    expected_b := jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_b_id,
      'rooms', expected_rooms
    );

    execute 'set local role authenticated';

    listing := public.get_staff_rooms(hospital_a_id);

    assert listing = expected_a,
      'The response must contain exactly the caller, hospital and ordered room fields.';

    assert jsonb_array_length(listing -> 'rooms') = 2,
      'Hospital A must contain exactly its two fixture rooms.';

    assert listing #>> '{rooms,0,room_id}' = room_a_id::text,
      'Rooms must be ordered by slug.';

    assert listing #> '{rooms,0,revision}' = '1'::jsonb,
      'The listing must return the updated database-maintained revision.';

    assert listing #>> '{rooms,0,department_id}' = department_id_a::text,
      'An inactive department must not hide its room.';

    assert listing #> '{rooms,0,floor_number}' = '-1'::jsonb,
      'Basement floor numbers must be preserved.';

    assert (listing #>> '{rooms,0,map_verified_at}')::timestamptz =
      '2026-01-01T00:00:00.123456Z'::timestamptz,
      'Map verification timestamps must preserve microsecond precision.';

    assert listing #> '{rooms,1,is_active}' = 'false'::jsonb,
      'Inactive rooms must remain available to authorized staff.';

    assert listing #> '{rooms,1,department_id}' = 'null'::jsonb
      and listing #> '{rooms,1,map_verified_at}' = 'null'::jsonb,
      'Nullable room fields must remain explicit JSON nulls.';

    execute 'reset role';

    insert into public.hospital_admins (
      hospital_id, user_id, is_active, revision
    )
    values (hospital_b_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_rooms(hospital_a_id) = expected_a,
      'Multiple assignments must not mix Hospital B rooms into Hospital A.';

    assert public.get_staff_rooms(hospital_b_id) = expected_b,
      'Multiple assignments must not mix Hospital A rooms into Hospital B.';

    execute 'reset role';

    update public.hospitals
    set is_active = false
    where hospital_id = hospital_a_id;

    execute 'set local role authenticated';

    assert public.get_staff_rooms(hospital_a_id) = expected_a,
      'An assigned administrator must still manage an inactive hospital.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_b_id
      and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_rooms(hospital_b_id);
      raise exception 'FAIL: revoked Hospital B membership was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'A remaining Hospital A assignment must not preserve Hospital B access.';
    end;

    assert public.get_staff_rooms(hospital_a_id) = expected_a,
      'Revoking Hospital B must not remove Hospital A access.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id
      and user_id = test_user_id;

    insert into sebapath_private.super_admins (user_id, is_active)
    values (test_user_id, true);

    execute 'set local role authenticated';

    assert public.get_staff_rooms(hospital_a_id) = expected_a,
      'Super Admin access must include inactive hospitals without active assignments.';

    assert public.get_staff_rooms(hospital_b_id) = expected_b,
      'Super Admin results must remain scoped to the requested hospital.';

    begin
      perform public.get_staff_rooms(missing_hospital_id);
      raise exception 'FAIL: a nonexistent hospital was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND',
          'A Super Admin must receive the missing hospital outcome.';
    end;

    execute 'reset role';

    update auth.users
    set banned_until = now() + interval '1 hour'
    where id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_rooms(hospital_a_id);
      raise exception 'FAIL: a banned Super Admin was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE',
          'Account eligibility must apply to Super Admin listings.';
    end;

    execute 'reset role';

    update auth.users
    set banned_until = null
    where id = test_user_id;

    update sebapath_private.super_admins
    set is_active = false
    where user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_rooms(hospital_a_id);
      raise exception 'FAIL: revoked Super Admin access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Revoked roles must not grant room listing access.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'STAFF_ROOMS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'STAFF_ROOMS_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres',
    'The original database role must be restored.';

  assert not exists (
    select 1 from auth.users where id = test_user_id
  ), 'The test account must have been rolled back.';

  assert not exists (
    select 1 from public.hospitals
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The test hospitals must have been rolled back.';

  assert not exists (
    select 1 from public.departments
    where department_id = department_id_a
  ), 'The test department must have been rolled back.';

  assert not exists (
    select 1 from public.rooms
    where room_id in (room_a_id, inactive_room_id, room_b_id)
  ), 'The test rooms must have been rolled back.';

  assert not exists (
    select 1 from public.hospital_admins
    where user_id = test_user_id
  ), 'The test hospital assignments must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.super_admins
    where user_id = test_user_id
  ), 'The test Super Admin membership must have been rolled back.';

  raise notice
    'PASS: staff room permissions, MFA, identity, fields, revisions, isolation, revocation and cleanup';
end;
$test$;