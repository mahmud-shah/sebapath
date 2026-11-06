do $test$
declare
  test_user_id uuid := gen_random_uuid();
  test_hospital_id uuid;
  missing_hospital_id uuid := gen_random_uuid();
  active_department_id uuid := gen_random_uuid();
  inactive_department_id uuid := gen_random_uuid();
  slug_prefix text := 'listing-' || replace(gen_random_uuid()::text, '-', '');
  listing jsonb;
  expected_departments jsonb;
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
    'public.get_staff_departments(uuid)',
    'execute'
  ), 'Anonymous users must not execute the department listing.';

  assert not has_function_privilege(
    'service_role',
    'public.get_staff_departments(uuid)',
    'execute'
  ), 'The service role must not execute the department listing.';

  assert has_function_privilege(
    'authenticated',
    'public.get_staff_departments(uuid)',
    'execute'
  ), 'Authenticated users must be able to request authorized listings.';

  select hospital_id
  into test_hospital_id
  from public.hospitals
  order by hospital_id
  limit 1;

  assert test_hospital_id is not null,
    'This test requires at least one existing hospital.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = missing_hospital_id
  ), 'The missing hospital fixture must not exist.';

  begin
    insert into auth.users (
      id,
      email,
      email_confirmed_at,
      is_anonymous
    )
    values (
      test_user_id,
      'department-listing-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_active
    )
    values
      (
        active_department_id,
        test_hospital_id,
        slug_prefix || '-active',
        'পরীক্ষা বিভাগ',
        'Listing test active',
        true
      ),
      (
        inactive_department_id,
        test_hospital_id,
        slug_prefix || '-inactive',
        'নিষ্ক্রিয় পরীক্ষা বিভাগ',
        'Listing test inactive',
        false
      );

    update public.departments
    set name_en = 'Listing test active updated'
    where department_id = active_department_id;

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
      perform public.get_staff_departments(test_hospital_id);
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
      perform public.get_staff_departments(test_hospital_id);
      raise exception 'FAIL: an unassigned account was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'MFA alone must not grant hospital access.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values (
      test_hospital_id,
      test_user_id,
      true,
      0
    );

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'department_id', department_id,
          'hospital_id', hospital_id,
          'slug', slug,
          'name_bn', name_bn,
          'name_en', name_en,
          'is_active', is_active,
          'revision', revision
        )
        order by slug, department_id
      ),
      '[]'::jsonb
    )
    into expected_departments
    from public.departments
    where hospital_id = test_hospital_id;

    execute 'set local role authenticated';

    listing := public.get_staff_departments(test_hospital_id);

    assert listing = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', test_hospital_id,
      'departments', expected_departments
    ), 'The response must match the caller, hospital and ordered department data.';

    assert exists (
      select 1
      from jsonb_array_elements(listing -> 'departments') as item(value)
      where value ->> 'department_id' = active_department_id::text
        and value -> 'revision' = '1'::jsonb
        and value -> 'is_active' = 'true'::jsonb
    ), 'The listing must return the current database-maintained revision.';

    assert exists (
      select 1
      from jsonb_array_elements(listing -> 'departments') as item(value)
      where value ->> 'department_id' = inactive_department_id::text
        and value -> 'is_active' = 'false'::jsonb
    ), 'Inactive departments must remain available to authorized staff.';

    begin
      perform public.get_staff_departments(null);
      raise exception 'FAIL: a null hospital ID was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID',
          'Expected invalid hospital input to be rejected.';
    end;

    begin
      perform public.get_staff_departments(missing_hospital_id);
      raise exception 'FAIL: an unassigned hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'An assigned admin must not inspect another hospital.';
    end;

    execute 'reset role';

    update public.hospital_admins
    set is_active = false,
        revision = revision + 1
    where hospital_id = test_hospital_id
      and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_departments(test_hospital_id);
      raise exception 'FAIL: revoked hospital access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Revoked membership must not grant listing access.';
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

    execute 'set local role authenticated';

    listing := public.get_staff_departments(test_hospital_id);

    assert listing -> 'departments' = expected_departments,
      'Super Admin access must not require an active hospital assignment.';

    begin
      perform public.get_staff_departments(missing_hospital_id);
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
      perform public.get_staff_departments(test_hospital_id);
      raise exception 'FAIL: a banned Super Admin was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE',
          'Account eligibility must apply to Super Admins.';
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
      perform public.get_staff_departments(test_hospital_id);
      raise exception 'FAIL: revoked Super Admin access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Revoked Super Admin membership must not grant listing access.';
    end;

    execute 'reset role';

    completed := true;

    -- Roll back all fixture changes after successful assertions.
    raise exception using
      errcode = 'ZX001',
      message = 'STAFF_DEPARTMENTS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'STAFF_DEPARTMENTS_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

  assert current_user = 'postgres',
    'The original database role must be restored.';

  assert not exists (
    select 1 from auth.users where id = test_user_id
  ), 'The test account must have been rolled back.';

  assert not exists (
    select 1
    from public.departments
    where department_id in (
      active_department_id,
      inactive_department_id
    )
  ), 'The test departments must have been rolled back.';

  assert not exists (
    select 1
    from public.hospital_admins
    where user_id = test_user_id
  ), 'The hospital membership must have been rolled back.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id = test_user_id
  ), 'The Super Admin membership must have been rolled back.';

  raise notice
    'PASS: staff department identity, MFA, scope, revisions, revocation and cleanup checks';
end;
$test$;