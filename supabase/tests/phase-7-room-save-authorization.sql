do $test$
declare
  admin_id uuid := gen_random_uuid();
  super_id uuid := gen_random_uuid();
  ordinary_id uuid := gen_random_uuid();
  hospital_a uuid := gen_random_uuid();
  hospital_b uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  department_b uuid := gen_random_uuid();
  room_b uuid;
  caller_id uuid;
  scenario text;
  expected_error text;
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
    values
      (admin_id, admin_id::text || '@example.invalid', now(), false),
      (super_id, super_id::text || '@example.invalid', now(), false),
      (ordinary_id, ordinary_id::text || '@example.invalid', now(), false);

    insert into public.hospitals (
      hospital_id, slug, name_bn, name_en, is_demo, is_active
    )
    values
      (
        hospital_a, 'room-auth-a-' || hospital_a::text,
        'পরীক্ষামূলক হাসপাতাল', 'Room Authorization A', true, true
      ),
      (
        hospital_b, 'room-auth-b-' || hospital_b::text,
        'পরীক্ষামূলক হাসপাতাল', 'Room Authorization B', true, false
      );

    insert into public.departments (
      department_id, hospital_id, slug, name_bn, name_en, is_active
    )
    values (
      department_b, hospital_b, 'test-department',
      'পরীক্ষামূলক বিভাগ', 'Test Department', false
    );

    insert into public.hospital_admins (
      hospital_id, user_id, is_active
    )
    values (hospital_a, admin_id, true);

    insert into sebapath_private.super_admins (
      user_id, is_active
    )
    values (super_id, true);

    foreach scenario in array array[
      'missing-identity',
      'ordinary-account',
      'banned-account',
      'unconfirmed-account',
      'anonymous-account',
      'deleted-account',
      'revoked-hospital-admin'
    ] loop
      caller_id := admin_id;

      if scenario = 'missing-identity' then
        caller_id := null;
        expected_error := 'AUTHENTICATION_REQUIRED';

      elsif scenario = 'ordinary-account' then
        caller_id := ordinary_id;
        expected_error := 'HOSPITAL_ACCESS_REQUIRED';

      elsif scenario = 'revoked-hospital-admin' then
        update public.hospital_admins
        set is_active = false,
            revision = revision + 1
        where user_id = admin_id
          and hospital_id = hospital_a;

        expected_error := 'HOSPITAL_ACCESS_REQUIRED';

      else
        expected_error := 'STAFF_ACCOUNT_UNAVAILABLE';

        if scenario = 'banned-account' then
          update auth.users
          set banned_until = now() + interval '1 hour'
          where id = admin_id;

        elsif scenario = 'unconfirmed-account' then
          update auth.users
          set email_confirmed_at = null
          where id = admin_id;

        elsif scenario = 'anonymous-account' then
          update auth.users
          set is_anonymous = true
          where id = admin_id;

        elsif scenario = 'deleted-account' then
          update auth.users
          set deleted_at = now()
          where id = admin_id;
        end if;
      end if;

      perform set_config(
        'request.jwt.claim.sub',
        coalesce(caller_id::text, ''),
        true
      );

      perform set_config(
        'request.jwt.claims',
        jsonb_build_object(
          'role', 'authenticated',
          'sub', caller_id,
          'aal', 'aal2'
        )::text,
        true
      );

      execute 'set local role authenticated';

      begin
        perform public.save_staff_room(
          hospital_a, null, null, 'authorization-room',
          'কক্ষ', 'Room', 'ভবন', 'Building',
          0, 'নিচতলা', 'Ground floor', 'R-01',
          null, null, null, null,
          true, null, null, null, null, null
        );

        raise exception 'FAIL: unauthorized scenario accepted: %', scenario;
      exception
        when insufficient_privilege then
          assert sqlerrm = expected_error,
            'Unexpected rejection for ' || scenario || ': ' || sqlerrm;
      end;

      execute 'reset role';

      update auth.users
      set banned_until = null,
          email_confirmed_at = now(),
          is_anonymous = false,
          deleted_at = null
      where id = admin_id;

      if scenario = 'revoked-hospital-admin' then
        update public.hospital_admins
        set is_active = true,
            revision = revision + 1
        where user_id = admin_id
          and hospital_id = hospital_a;
      end if;
    end loop;

    assert not exists (
      select 1 from public.rooms
      where hospital_id in (hospital_a, hospital_b)
    ), 'Rejected authorization checks must not create rooms.';

    assert not exists (
      select 1 from sebapath_private.room_audit_log
      where hospital_id in (hospital_a, hospital_b)
    ), 'Rejected authorization checks must not create audit records.';

    perform set_config('request.jwt.claim.sub', super_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', super_id,
        'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    result := public.save_staff_room(
      hospital_b, null, department_b, 'super-admin-room',
      'কক্ষ', 'Room', 'ভবন', 'Building',
      0, 'নিচতলা', 'Ground floor', 'R-01',
      null, null, null, null,
      false, null, null, null, null, null
    );

    room_b := (result ->> 'room_id')::uuid;

    assert room_b is not null, 'A successful save must return a room ID.';

    assert result ->> 'hospital_id' = hospital_b::text,
      'Super Admin must be able to manage an inactive hospital.';

    assert result ->> 'department_id' = department_b::text,
      'An existing department in the same hospital may be linked.';

    assert result ->> 'revision' = '0',
      'A new room must start at revision zero.';

    begin
      perform public.save_staff_room(
        hospital_a, room_b, null, 'super-admin-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        false, null, null, null, null, 0
      );

      raise exception 'FAIL: a room from another hospital was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'ROOM_NOT_FOUND',
          'Expected room hospital scope rejection.';
    end;

    begin
      perform public.save_staff_room(
        missing_hospital_id, null, null, 'missing-hospital-room',
        'কক্ষ', 'Room', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        false, null, null, null, null, null
      );

      raise exception 'FAIL: a missing hospital was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND',
          'Expected missing hospital rejection for an authorized Super Admin.';
    end;

    execute 'reset role';

    assert exists (
      select 1
      from sebapath_private.room_audit_log
      where room_id = room_b
        and hospital_id = hospital_b
        and actor_user_id = super_id
        and previous_value is null
        and next_value = result
    ), 'The creation audit must identify the Super Admin caller.';

    update sebapath_private.super_admins
    set is_active = false,
        revision = revision + 1
    where user_id = super_id;

    execute 'set local role authenticated';

    begin
      perform public.save_staff_room(
        hospital_b, room_b, department_b, 'super-admin-room',
        'কক্ষ', 'Unauthorized edit', 'ভবন', 'Building',
        0, 'নিচতলা', 'Ground floor', 'R-01',
        null, null, null, null,
        false, null, null, null, null, 0
      );

      raise exception 'FAIL: a revoked Super Admin was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Expected revoked Super Admin rejection.';
    end;

    execute 'reset role';

    assert (
      select revision = 0
        and name_en = 'Room'
        and hospital_id = hospital_b
        and department_id = department_b
      from public.rooms
      where room_id = room_b
    ), 'Rejected saves must preserve the room and its revision.';

    assert (
      select count(*) = 1
      from sebapath_private.room_audit_log
      where hospital_id in (hospital_a, hospital_b)
    ), 'Only the successful creation should be audited.';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROOM_AUTHORIZATION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'ROOM_AUTHORIZATION_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

  assert current_user = 'postgres',
    'The original database role must be restored.';

  assert not exists (
    select 1 from public.rooms
    where hospital_id in (hospital_a, hospital_b)
  ), 'Test rooms must be rolled back.';

  assert not exists (
    select 1 from sebapath_private.room_audit_log
    where hospital_id in (hospital_a, hospital_b)
  ), 'Test audit records must be rolled back.';

  assert not exists (
    select 1 from public.departments where department_id = department_b
  ), 'The test department must be rolled back.';

  assert not exists (
    select 1 from public.hospital_admins where user_id = admin_id
  ), 'The test hospital membership must be rolled back.';

  assert not exists (
    select 1 from sebapath_private.super_admins where user_id = super_id
  ), 'The test Super Admin membership must be rolled back.';

  assert not exists (
    select 1 from public.hospitals
    where hospital_id in (hospital_a, hospital_b)
  ), 'Test hospitals must be rolled back.';

  assert not exists (
    select 1 from auth.users
    where id in (admin_id, super_id, ordinary_id)
  ), 'Test accounts must be rolled back.';

  raise notice
    'PASS: room save account eligibility, revoked access, Super Admin scope and cleanup';
end;
$test$;