do $test$
declare
  test_user_id uuid := gen_random_uuid();
  active_hospital_id uuid := gen_random_uuid();
  inactive_hospital_id uuid := gen_random_uuid();
  unassigned_hospital_id uuid := gen_random_uuid();
  result jsonb;
  expected_hospitals jsonb;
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
    'public.get_staff_hospitals()',
    'execute'
  ), 'Anonymous users must not execute the staff hospital function.';

  assert not has_function_privilege(
    'service_role',
    'public.get_staff_hospitals()',
    'execute'
  ), 'The service role must not execute the staff hospital function.';

  assert has_function_privilege(
    'authenticated',
    'public.get_staff_hospitals()',
    'execute'
  ), 'Authenticated users must be able to request their staff hospitals.';

  begin
    insert into auth.users (
      id,
      email,
      email_confirmed_at,
      is_anonymous
    )
    values (
      test_user_id,
      'staff-hospitals-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_demo,
      is_active
    )
    values
      (
        active_hospital_id,
        'staff-test-' || active_hospital_id::text,
        'সক্রিয় পরীক্ষামূলক হাসপাতাল',
        'Staff Test A',
        true,
        true
      ),
      (
        inactive_hospital_id,
        'staff-test-' || inactive_hospital_id::text,
        'নিষ্ক্রিয় পরীক্ষামূলক হাসপাতাল',
        'Staff Test B',
        true,
        false
      ),
      (
        unassigned_hospital_id,
        'staff-test-' || unassigned_hospital_id::text,
        'অনির্ধারিত পরীক্ষামূলক হাসপাতাল',
        'Staff Test C',
        true,
        true
      );

    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config(
      'request.jwt.claims',
      '{"role":"authenticated","aal":"aal2"}',
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_hospitals();
      raise exception 'FAIL: a missing caller identity was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'AUTHENTICATION_REQUIRED',
          'Expected an authentication requirement.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claim.sub',
      test_user_id::text,
      true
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
      perform public.get_staff_hospitals();
      raise exception 'FAIL: aal1 access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED',
          'Expected the MFA requirement.';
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
      perform public.get_staff_hospitals();
      raise exception 'FAIL: an account without staff membership was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCESS_REQUIRED',
          'MFA alone must not grant staff hospital access.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values
      (active_hospital_id, test_user_id, true, 0),
      (inactive_hospital_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert exists (
      select 1
      from public.hospitals
      where hospital_id = unassigned_hospital_id
    ), 'The unassigned active hospital must be publicly readable for this test.';

    result := public.get_staff_hospitals();

    assert result = jsonb_build_object(
      'user_id', test_user_id,
      'hospitals', jsonb_build_array(
        jsonb_build_object(
          'hospital_id', active_hospital_id,
          'name_bn', 'সক্রিয় পরীক্ষামূলক হাসপাতাল',
          'name_en', 'Staff Test A',
          'is_demo', true,
          'is_active', true
        ),
        jsonb_build_object(
          'hospital_id', inactive_hospital_id,
          'name_bn', 'নিষ্ক্রিয় পরীক্ষামূলক হাসপাতাল',
          'name_en', 'Staff Test B',
          'is_demo', true,
          'is_active', false
        )
      )
    ), 'Return exactly the assigned hospitals, including inactive hospitals, in order.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where user_id = test_user_id
      and hospital_id = active_hospital_id;

    execute 'set local role authenticated';

    result := public.get_staff_hospitals();

    assert jsonb_array_length(result -> 'hospitals') = 1,
      'A revoked assignment must disappear from the next request.';

    assert result -> 'hospitals' -> 0 ->> 'hospital_id' =
      inactive_hospital_id::text,
      'The remaining inactive assigned hospital must still be returned.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where user_id = test_user_id
      and hospital_id = inactive_hospital_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_hospitals();
      raise exception 'FAIL: an account with all assignments revoked was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCESS_REQUIRED',
          'Revoking every assignment must remove staff hospital access.';
    end;

    execute 'reset role';

    insert into sebapath_private.super_admins (
      user_id,
      is_active
    )
    values (
      test_user_id,
      true
    );

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'hospital_id', hospital.hospital_id,
          'name_bn', hospital.name_bn,
          'name_en', hospital.name_en,
          'is_demo', hospital.is_demo,
          'is_active', hospital.is_active
        )
        order by hospital.name_en, hospital.hospital_id
      ),
      '[]'::jsonb
    )
    into expected_hospitals
    from public.hospitals as hospital;

    execute 'set local role authenticated';

    result := public.get_staff_hospitals();

    assert result = jsonb_build_object(
      'user_id', test_user_id,
      'hospitals', expected_hospitals
    ), 'A Super Admin must receive all hospitals without individual assignments.';

    execute 'reset role';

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
      perform public.get_staff_hospitals();
      raise exception 'FAIL: a Super Admin without MFA was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED',
          'Super Admin membership must not bypass MFA.';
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

    update auth.users
    set banned_until = now() + interval '1 hour'
    where id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_hospitals();
      raise exception 'FAIL: a banned Super Admin was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE',
          'An active administrative role must not bypass account eligibility.';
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
      perform public.get_staff_hospitals();
      raise exception 'FAIL: a revoked Super Admin was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCESS_REQUIRED',
          'Revoked Super Admin membership must not grant hospital access.';
    end;

    execute 'reset role';

    completed := true;

    -- Roll back fixtures and session settings after successful assertions.
    raise exception using
      errcode = 'ZX001',
      message = 'STAFF_HOSPITALS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'STAFF_HOSPITALS_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

  assert current_user = 'postgres',
    'The original database role must be restored.';

  assert not exists (
    select 1
    from auth.users
    where id = test_user_id
  ), 'The test account must have been rolled back.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id in (
      active_hospital_id,
      inactive_hospital_id,
      unassigned_hospital_id
    )
  ), 'The test hospitals must have been rolled back.';

  assert not exists (
    select 1
    from public.hospital_admins
    where user_id = test_user_id
  ), 'The test hospital assignments must have been rolled back.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id = test_user_id
  ), 'The test Super Admin membership must have been rolled back.';

  raise notice
    'PASS: staff hospital identity, MFA, scope, inactive hospitals, revocation and cleanup checks';
end;
$test$;