do $test$
declare
  test_user_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  department_a_id uuid := gen_random_uuid();
  department_b_id uuid := gen_random_uuid();
  result jsonb;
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

  begin
    insert into auth.users (
      id,
      email,
      email_confirmed_at,
      is_anonymous
    )
    values (
      test_user_id,
      'department-scope-' || test_user_id::text || '@example.invalid',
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
        hospital_a_id,
        'department-test-' || hospital_a_id::text,
        'পরীক্ষামূলক হাসপাতাল ক',
        'Department Test A',
        true,
        true
      ),
      (
        hospital_b_id,
        'department-test-' || hospital_b_id::text,
        'পরীক্ষামূলক হাসপাতাল খ',
        'Department Test B',
        true,
        true
      );

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values (
      hospital_a_id,
      test_user_id,
      true,
      0
    );

    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_active
    )
    values (
      department_b_id,
      hospital_b_id,
      'scope-test',
      'পরীক্ষা বিভাগ খ',
      'Department B',
      true
    );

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
        'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    result := public.get_staff_departments(hospital_a_id);

    assert result = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'departments', '[]'::jsonb
    ), 'An authorized empty hospital must return an empty array.';

    begin
      perform public.get_staff_departments(hospital_b_id);
      raise exception 'FAIL: an existing unassigned hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Hospital A membership must not authorize Hospital B.';
    end;

    execute 'reset role';

    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_active
    )
    values (
      department_a_id,
      hospital_a_id,
      'scope-test',
      'পরীক্ষা বিভাগ ক',
      'Department A',
      false
    );

    expected_a := jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'departments', jsonb_build_array(
        jsonb_build_object(
          'department_id', department_a_id,
          'hospital_id', hospital_a_id,
          'slug', 'scope-test',
          'name_bn', 'পরীক্ষা বিভাগ ক',
          'name_en', 'Department A',
          'is_active', false,
          'revision', 0
        )
      )
    );

    expected_b := jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_b_id,
      'departments', jsonb_build_array(
        jsonb_build_object(
          'department_id', department_b_id,
          'hospital_id', hospital_b_id,
          'slug', 'scope-test',
          'name_bn', 'পরীক্ষা বিভাগ খ',
          'name_en', 'Department B',
          'is_active', true,
          'revision', 0
        )
      )
    );

    execute 'set local role authenticated';

    result := public.get_staff_departments(hospital_a_id);

    assert result = expected_a,
      'Hospital A must return only its own department, including inactive entries.';

    execute 'reset role';

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values (
      hospital_b_id,
      test_user_id,
      true,
      0
    );

    execute 'set local role authenticated';

    assert public.get_staff_departments(hospital_a_id) = expected_a,
      'Multiple assignments must not mix departments into Hospital A.';

    assert public.get_staff_departments(hospital_b_id) = expected_b,
      'Multiple assignments must not mix departments into Hospital B.';

    execute 'reset role';

    update public.hospitals
    set is_active = false
    where hospital_id = hospital_a_id;

    execute 'set local role authenticated';

    assert public.get_staff_departments(hospital_a_id) = expected_a,
      'An assigned administrator must still manage an inactive hospital.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false,
        revision = revision + 1
    where hospital_id = hospital_b_id
      and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_departments(hospital_b_id);
      raise exception 'FAIL: a revoked Hospital B assignment was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'A remaining Hospital A assignment must not preserve Hospital B access.';
    end;

    assert public.get_staff_departments(hospital_a_id) = expected_a,
      'Revoking Hospital B must not remove the Hospital A assignment.';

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

    assert public.get_staff_departments(hospital_a_id) = expected_a,
      'Super Admin results must remain scoped to Hospital A.';

    assert public.get_staff_departments(hospital_b_id) = expected_b,
      'Super Admin results must remain scoped to Hospital B.';

    execute 'reset role';

    completed := true;

    -- Roll back fixtures and session settings after successful assertions.
    raise exception using
      errcode = 'ZX001',
      message = 'STAFF_DEPARTMENT_ISOLATION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'STAFF_DEPARTMENT_ISOLATION_TEST_ROLLBACK'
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
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The test hospitals must have been rolled back.';

  assert not exists (
    select 1
    from public.departments
    where department_id in (department_a_id, department_b_id)
  ), 'The test departments must have been rolled back.';

  assert not exists (
    select 1
    from public.hospital_admins
    where user_id = test_user_id
  ), 'The hospital assignments must have been rolled back.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id = test_user_id
  ), 'The Super Admin membership must have been rolled back.';

  raise notice
    'PASS: empty department lists, hospital isolation, inactive hospitals and cleanup';
end;
$test$;