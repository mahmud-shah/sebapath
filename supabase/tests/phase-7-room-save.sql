do $test$
declare
  admin_id uuid := gen_random_uuid();
  hospital_a uuid := gen_random_uuid();
  hospital_b uuid := gen_random_uuid();
  department_b uuid := gen_random_uuid();
  saved_room_id uuid;
  result jsonb;
  original_result jsonb;
  role_name text;
  rpc_signature text :=
    'public.save_staff_room(uuid,uuid,uuid,text,text,text,text,text,'
    'integer,text,text,text,text,text,text,text,'
    'boolean,numeric,numeric,text,timestamptz,bigint)';
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert has_function_privilege(
    'authenticated', rpc_signature, 'EXECUTE'
  ), 'Authenticated users need room RPC permission.';

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(
      role_name, rpc_signature, 'EXECUTE'
    ), 'Unexpected room RPC permission for ' || role_name;
  end loop;

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(
      role_name, 'public.rooms', 'INSERT'
    ), 'Direct room insert permission remains.';

    assert not has_any_column_privilege(
      role_name, 'public.rooms', 'UPDATE'
    ), 'Direct room update permission remains.';

    assert not has_table_privilege(
      role_name, 'public.rooms', 'DELETE'
    ), 'Direct room delete permission remains.';

    assert not has_table_privilege(
      role_name, 'public.rooms', 'TRUNCATE'
    ), 'Direct room truncate permission remains.';

    assert has_table_privilege(
      role_name, 'public.rooms', 'SELECT'
    ), 'Room read permissions must be preserved.';
  end loop;

  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    assert not has_table_privilege(
      role_name,
      'sebapath_private.room_audit_log',
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'
    ), 'Room audit records must remain private.';
  end loop;

  begin
    insert into auth.users (
      id, email, email_confirmed_at, is_anonymous
    )
    values (
      admin_id, admin_id::text || '@example.invalid', now(), false
    );

    insert into public.hospitals (
      hospital_id, slug, name_bn, name_en, is_demo, is_active
    )
    values
      (
        hospital_a, 'room-save-a-' || hospital_a::text,
        'পরীক্ষামূলক হাসপাতাল', 'Room Save A', true, true
      ),
      (
        hospital_b, 'room-save-b-' || hospital_b::text,
        'পরীক্ষামূলক হাসপাতাল', 'Room Save B', true, false
      );

    insert into public.departments (
      department_id, hospital_id, slug, name_bn, name_en
    )
    values (
      department_b, hospital_b, 'test-department', 'বিভাগ', 'Department'
    );

    insert into public.hospital_admins (
      hospital_id, user_id, is_active
    )
    values (hospital_a, admin_id, true);

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated', 'sub', admin_id, 'aal', 'aal1'
      )::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.save_staff_room(
        hospital_a, null, null, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        true, null, null, null, null, null
      );
      raise exception 'FAIL: aal1 was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Expected MFA rejection.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.save_staff_room(
        hospital_b, null, null, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        true, null, null, null, null, null
      );
      raise exception 'FAIL: another hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Expected hospital access rejection.';
    end;

    begin
      perform public.save_staff_room(
        hospital_a, null, department_b, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        true, null, null, null, null, null
      );
      raise exception 'FAIL: another hospital department was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'DEPARTMENT_NOT_FOUND',
          'Expected department scope rejection.';
    end;

    begin
      perform public.save_staff_room(
        hospital_a, null, null, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        true, 23.725, 90.398, 'building', null, null
      );
      raise exception 'FAIL: incomplete map verification was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_ROOM_CHANGE',
          'Expected incomplete map rejection.';
    end;

    begin
      perform public.save_staff_room(
        hospital_a, null, null, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        'চিহ্ন', null, null, null,
        true, null, null, null, null, null
      );
      raise exception 'FAIL: an incomplete bilingual pair was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_ROOM_CHANGE',
          'Expected bilingual pair rejection.';
    end;

    result := public.save_staff_room(
      hospital_a, null, null, 'test-room',
      '  কক্ষ  ', '  Room  ', 'ভবন', 'Building',
      0, 'নিচতলা', 'Ground floor', 'R-01',
      null, null, null, null,
      true, null, null, null, null, null
    );

    saved_room_id := (result ->> 'room_id')::uuid;
    original_result := result;

    assert saved_room_id is not null, 'Creation must return a room ID.';
    assert result ->> 'hospital_id' = hospital_a::text, 'Wrong hospital.';
    assert result ->> 'revision' = '0', 'Creation must start at zero.';
    assert result ->> 'name_bn' = 'কক্ষ', 'Bangla name was not trimmed.';
    assert result ->> 'name_en' = 'Room', 'English name was not trimmed.';
    assert result -> 'department_id' = 'null'::jsonb,
      'An unassigned room must retain a null department.';

    begin
      perform public.save_staff_room(
        hospital_a, null, null, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        true, null, null, null, null, null
      );
      raise exception 'FAIL: duplicate slug was accepted.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'ROOM_SLUG_CONFLICT',
          'Expected duplicate slug rejection.';
    end;

    result := public.save_staff_room(
      hospital_a, saved_room_id, null, 'test-room',
      'কক্ষ', 'Edited Room', 'ভবন', 'Building',
      0, 'নিচতলা', 'Ground floor', 'R-01',
      null, null, null, null,
      true, null, null, null, null, 0
    );

    assert result ->> 'revision' = '1', 'Edit must advance revision.';

    begin
      perform public.save_staff_room(
        hospital_a, saved_room_id, null, 'test-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        true, null, null, null, null, 0
      );
      raise exception 'FAIL: stale revision was accepted.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'ROOM_CHANGE_CONFLICT',
          'Expected stale revision rejection.';
    end;

    result := public.save_staff_room(
      hospital_a, saved_room_id, null, 'test-room',
      'কক্ষ', 'Edited Room', 'ভবন', 'Building',
      0, 'নিচতলা', 'Ground floor', 'R-01',
      null, null, null, null,
      true, null, null, null, null, 1
    );

    assert result ->> 'revision' = '1',
      'An unchanged save must retain its revision.';

    result := public.save_staff_room(
      hospital_a, saved_room_id, null, 'test-room',
      'কক্ষ', 'Edited Room', 'ভবন', 'Building',
      0, 'নিচতলা', 'Ground floor', 'R-01',
      null, null, null, null,
      false, null, null, null, null, 1
    );

    assert result ->> 'revision' = '2'
      and result ->> 'is_active' = 'false',
      'Deactivation must advance revision.';

    begin
      update public.rooms
      set name_en = 'Direct update'
      where room_id = saved_room_id;

      raise exception 'FAIL: direct update was accepted.';
    exception
      when insufficient_privilege then
        null;
    end;

    execute 'reset role';

    assert (
      select count(*) = 3
      from sebapath_private.room_audit_log
      where room_id = saved_room_id
    ), 'Only creation, editing and deactivation should be audited.';

    assert exists (
      select 1
      from sebapath_private.room_audit_log
      where room_id = saved_room_id
        and actor_user_id = admin_id
        and hospital_id = hospital_a
        and previous_value is null
        and next_value = original_result
    ), 'Creation audit must record the caller and saved values.';

    assert exists (
      select 1
      from sebapath_private.room_audit_log
      where room_id = saved_room_id
        and previous_value ->> 'revision' = '1'
        and next_value ->> 'revision' = '2'
        and next_value ->> 'is_active' = 'false'
    ), 'Update audit must preserve before and after values.';

    assert (
      select revision = 2 and name_en = 'Edited Room' and not is_active
      from public.rooms
      where room_id = saved_room_id
    ), 'Rejected saves must not change the stored room.';

    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';

    assert not exists (
      select 1 from public.rooms where room_id = saved_room_id
    ), 'Visitors must not see the deactivated room.';

    execute 'reset role';

    completed := true;
    raise exception using
      errcode = 'ZX001',
      message = 'ROOM_SAVE_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'ROOM_SAVE_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The original role must be restored.';

  assert not exists (
    select 1 from auth.users where id = admin_id
  ), 'The test account must be rolled back.';

  assert not exists (
    select 1 from public.hospital_admins where user_id = admin_id
  ), 'The test membership must be rolled back.';

  assert not exists (
    select 1 from public.rooms where hospital_id in (hospital_a, hospital_b)
  ), 'Test rooms must be rolled back.';

  assert not exists (
    select 1 from public.departments where department_id = department_b
  ), 'The test department must be rolled back.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a, hospital_b)
  ), 'Test hospitals must be rolled back.';

  assert not exists (
    select 1 from sebapath_private.room_audit_log
    where hospital_id in (hospital_a, hospital_b)
  ), 'Test audit records must be rolled back.';

  raise notice
    'PASS: room saves, MFA, isolation, revisions, audit records and cleanup';
end;
$test$;