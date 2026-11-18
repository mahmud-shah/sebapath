do $test$
declare
  test_user_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  department_a_id uuid := gen_random_uuid();
  department_b_id uuid := gen_random_uuid();
  room_a_id uuid := gen_random_uuid();
  test_a_id uuid := gen_random_uuid();
  inactive_test_id uuid := gen_random_uuid();
  test_b_id uuid := gen_random_uuid();
  listing jsonb;
  expected_tests jsonb;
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
    'public.get_staff_tests(uuid)',
    'execute'
  ), 'Anonymous users must not execute test listings.';

  assert not has_function_privilege(
    'service_role',
    'public.get_staff_tests(uuid)',
    'execute'
  ), 'The service role must not execute test listings.';

  assert has_function_privilege(
    'authenticated',
    'public.get_staff_tests(uuid)',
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
      'test-listing-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (
      hospital_id, slug, name_bn, name_en, is_demo, is_active
    )
    values
      (
        hospital_a_id,
        'test-listing-' || hospital_a_id::text,
        'পরীক্ষামূলক হাসপাতাল ক',
        'Test Listing A',
        true,
        true
      ),
      (
        hospital_b_id,
        'test-listing-' || hospital_b_id::text,
        'পরীক্ষামূলক হাসপাতাল খ',
        'Test Listing B',
        true,
        true
      );

    insert into public.departments (
      department_id, hospital_id, slug, name_bn, name_en, is_active
    )
    values
      (
        department_a_id,
        hospital_a_id,
        'listing-department',
        'পরীক্ষা বিভাগ',
        'Listing Department',
        false
      ),
      (
        department_b_id,
        hospital_b_id,
        'listing-department',
        'পরীক্ষা বিভাগ',
        'Listing Department',
        true
      );

    insert into public.rooms (
      room_id, hospital_id, slug, name_bn, name_en,
      building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number
    )
    values (
      room_a_id, hospital_a_id, 'listing-room', 'কক্ষ', 'Room',
      'প্রধান ভবন', 'Main Building', 0, 'নিচতলা', 'Ground Floor', '101'
    );

    insert into public.tests (
      test_id, hospital_id, department_id, slug,
      name_bn, name_en, explanation_bn, explanation_en
    )
    values (
      test_b_id,
      hospital_b_id,
      department_b_id,
      'aa-test',
      'অন্য হাসপাতালের পরীক্ষা',
      'Hospital B Test',
      'ব্যাখ্যা',
      'Explanation'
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
      perform public.get_staff_tests(hospital_a_id);
      raise exception 'FAIL: aal1 access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED',
          'Test listings must require MFA.';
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
      perform public.get_staff_tests(hospital_a_id);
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

    assert public.get_staff_tests(hospital_a_id) = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'tests', '[]'::jsonb
    ), 'An authorized empty hospital must return an empty array.';

    begin
      perform public.get_staff_tests(hospital_b_id);
      raise exception 'FAIL: an existing unassigned hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Hospital A access must not authorize Hospital B.';
    end;

    begin
      perform public.get_staff_tests(missing_hospital_id);
      raise exception 'FAIL: an unassigned missing hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Authorization must precede hospital existence disclosure.';
    end;

    begin
      perform public.get_staff_tests(null);
      raise exception 'FAIL: a null hospital ID was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID',
          'A null hospital ID must be rejected.';
    end;

    execute 'reset role';

    -- Insert in reverse slug order to verify deterministic sorting.
    insert into public.tests (
      test_id, hospital_id, department_id, slug,
      name_bn, name_en, explanation_bn, explanation_en,
      is_active
    )
    values (
      inactive_test_id,
      hospital_a_id,
      department_a_id,
      'zz-test',
      'নিষ্ক্রিয় পরীক্ষা',
      'Inactive Test',
      'ব্যাখ্যা',
      'Explanation',
      false
    );

    insert into public.tests (
      test_id, hospital_id, department_id, room_id, payment_room_id, slug,
      name_bn, name_en, explanation_bn, explanation_en,
      operating_hours_bn, operating_hours_en,
      sample_collection_hours_bn, sample_collection_hours_en,
      report_delivery_bn, report_delivery_en,
      fasting_required, token_required, appointment_required,
      cost_type, cost_amount, price_source, price_verified_at
    )
    values (
      test_a_id,
      hospital_a_id,
      department_a_id,
      room_a_id,
      room_a_id,
      'aa-test',
      'রক্ত পরীক্ষা',
      'Blood Test',
      'রক্তের নমুনা নেওয়া হয়।',
      'A blood sample is taken.',
      'সকাল ৮টা–দুপুর ২টা',
      '8 am–2 pm',
      'সকাল ৮টা–১১টা',
      '8–11 am',
      'পরের কর্মদিবস',
      'Next working day',
      true,
      false,
      null,
      'paid',
      150.00,
      'Demo fee list',
      '2026-01-01T00:00:00.123456Z'::timestamptz
    );

    update public.tests
    set name_en = 'Updated Blood Test'
    where test_id = test_a_id;

    -- Build expected JSON from an explicit projection of the stored fields.
    select jsonb_agg(to_jsonb(expected) order by expected.slug, expected.test_id)
    into expected_tests
    from (
      select
        test_id, hospital_id, department_id, room_id, payment_room_id, slug,
        name_bn, name_en, explanation_bn, explanation_en,
        operating_hours_bn, operating_hours_en,
        sample_collection_hours_bn, sample_collection_hours_en,
        report_delivery_bn, report_delivery_en,
        fasting_required, token_required, appointment_required,
        cost_type, cost_amount, price_source, price_verified_at,
        is_active, revision
      from public.tests
      where hospital_id = hospital_a_id
    ) as expected;

    expected_a := jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'tests', expected_tests
    );

    select jsonb_agg(to_jsonb(expected) order by expected.slug, expected.test_id)
    into expected_tests
    from (
      select
        test_id, hospital_id, department_id, room_id, payment_room_id, slug,
        name_bn, name_en, explanation_bn, explanation_en,
        operating_hours_bn, operating_hours_en,
        sample_collection_hours_bn, sample_collection_hours_en,
        report_delivery_bn, report_delivery_en,
        fasting_required, token_required, appointment_required,
        cost_type, cost_amount, price_source, price_verified_at,
        is_active, revision
      from public.tests
      where hospital_id = hospital_b_id
    ) as expected;

    expected_b := jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_b_id,
      'tests', expected_tests
    );

    execute 'set local role authenticated';

    listing := public.get_staff_tests(hospital_a_id);

    assert listing = expected_a,
      'The response must contain exactly the caller, hospital and ordered test fields.';

    assert jsonb_array_length(listing -> 'tests') = 2,
      'Hospital A must contain exactly its two fixture tests.';

    assert listing #>> '{tests,0,test_id}' = test_a_id::text,
      'Tests must be ordered by slug.';

    assert listing #> '{tests,0,revision}' = '1'::jsonb,
      'The listing must return the updated database-maintained revision.';

    assert listing #> '{tests,0,cost_amount}' = '150.00'::jsonb
      and listing #>> '{tests,0,price_source}' = 'Demo fee list',
      'Price details must be preserved.';

    assert (listing #>> '{tests,0,price_verified_at}')::timestamptz =
      '2026-01-01T00:00:00.123456Z'::timestamptz,
      'Price verification timestamps must preserve microsecond precision.';

    assert listing #> '{tests,0,fasting_required}' = 'true'::jsonb
      and listing #> '{tests,0,token_required}' = 'false'::jsonb
      and listing #> '{tests,0,appointment_required}' = 'null'::jsonb,
      'Known and unknown requirements must stay distinct.';

    assert listing #> '{tests,1,is_active}' = 'false'::jsonb,
      'Inactive tests must remain available to authorized staff.';

    assert listing #> '{tests,1,room_id}' = 'null'::jsonb
      and listing #> '{tests,1,cost_type}' = 'null'::jsonb
      and listing #> '{tests,1,price_verified_at}' = 'null'::jsonb,
      'Nullable test fields must remain explicit JSON nulls.';

    execute 'reset role';

    insert into public.hospital_admins (
      hospital_id, user_id, is_active, revision
    )
    values (hospital_b_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_tests(hospital_a_id) = expected_a,
      'Multiple assignments must not mix Hospital B tests into Hospital A.';

    assert public.get_staff_tests(hospital_b_id) = expected_b,
      'Multiple assignments must not mix Hospital A tests into Hospital B.';

    execute 'reset role';

    update public.hospitals
    set is_active = false
    where hospital_id = hospital_a_id;

    execute 'set local role authenticated';

    assert public.get_staff_tests(hospital_a_id) = expected_a,
      'An assigned administrator must still manage an inactive hospital.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_b_id
      and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_tests(hospital_b_id);
      raise exception 'FAIL: revoked Hospital B membership was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'A remaining Hospital A assignment must not preserve Hospital B access.';
    end;

    assert public.get_staff_tests(hospital_a_id) = expected_a,
      'Revoking Hospital B must not remove Hospital A access.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id
      and user_id = test_user_id;

    insert into sebapath_private.super_admins (user_id, is_active)
    values (test_user_id, true);

    execute 'set local role authenticated';

    assert public.get_staff_tests(hospital_a_id) = expected_a,
      'Super Admin access must include inactive hospitals without active assignments.';

    assert public.get_staff_tests(hospital_b_id) = expected_b,
      'Super Admin results must remain scoped to the requested hospital.';

    begin
      perform public.get_staff_tests(missing_hospital_id);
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
      perform public.get_staff_tests(hospital_a_id);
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
      perform public.get_staff_tests(hospital_a_id);
      raise exception 'FAIL: revoked Super Admin access was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED',
          'Revoked roles must not grant test listing access.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'STAFF_TESTS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'STAFF_TESTS_TEST_ROLLBACK' then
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
    where department_id in (department_a_id, department_b_id)
  ), 'The test departments must have been rolled back.';

  assert not exists (
    select 1 from public.tests
    where test_id in (test_a_id, inactive_test_id, test_b_id)
  ), 'The test records must have been rolled back.';

  assert not exists (
    select 1 from public.rooms
    where room_id = room_a_id
  ), 'The test room must have been rolled back.';

  assert not exists (
    select 1 from public.hospital_admins
    where user_id = test_user_id
  ), 'The test hospital assignments must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.super_admins
    where user_id = test_user_id
  ), 'The test Super Admin membership must have been rolled back.';

  raise notice
    'PASS: staff test permissions, MFA, identity, fields, revisions, isolation, revocation and cleanup';
end;
$test$;
