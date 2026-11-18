do $test$
declare
  admin_id uuid := gen_random_uuid();
  hospital_a uuid := gen_random_uuid();
  hospital_b uuid := gen_random_uuid();
  department_a uuid := gen_random_uuid();
  department_b uuid := gen_random_uuid();
  room_a uuid := gen_random_uuid();
  room_b uuid := gen_random_uuid();
  saved_test_id uuid;
  result jsonb;
  original_result jsonb;
  verified_result jsonb;
  role_name text;
  rpc_signature text :=
    'public.save_staff_test(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,'
    'text,text,text,text,text,text,'
    'boolean,boolean,boolean,text,numeric,text,boolean,boolean,bigint)';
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
  ), 'Authenticated users need test RPC permission.';

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(
      role_name, rpc_signature, 'EXECUTE'
    ), 'Unexpected test RPC permission for ' || role_name;
  end loop;

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(
      role_name, 'public.tests', 'INSERT'
    ), 'Direct test insert permission remains.';

    assert not has_any_column_privilege(
      role_name, 'public.tests', 'UPDATE'
    ), 'Direct test update permission remains.';

    assert not has_table_privilege(
      role_name, 'public.tests', 'DELETE'
    ), 'Direct test delete permission remains.';

    assert not has_table_privilege(
      role_name, 'public.tests', 'TRUNCATE'
    ), 'Direct test truncate permission remains.';

    assert has_table_privilege(
      role_name, 'public.tests', 'SELECT'
    ), 'Test read permissions must be preserved.';
  end loop;

  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    assert not has_table_privilege(
      role_name,
      'sebapath_private.test_audit_log',
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'
    ), 'Test audit records must remain private.';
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
        hospital_a, 'test-save-a-' || hospital_a::text,
        'পরীক্ষামূলক হাসপাতাল', 'Test Save A', true, true
      ),
      (
        hospital_b, 'test-save-b-' || hospital_b::text,
        'পরীক্ষামূলক হাসপাতাল', 'Test Save B', true, false
      );

    insert into public.departments (
      department_id, hospital_id, slug, name_bn, name_en
    )
    values
      (department_a, hospital_a, 'test-department', 'বিভাগ', 'Department'),
      (department_b, hospital_b, 'test-department', 'বিভাগ', 'Department');

    insert into public.rooms (
      room_id, hospital_id, slug, name_bn, name_en,
      building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number
    )
    values
      (
        room_a, hospital_a, 'test-room', 'কক্ষ', 'Room',
        'ভবন', 'Building', 0, 'নিচতলা', 'Ground floor', 'R-01'
      ),
      (
        room_b, hospital_b, 'test-room', 'কক্ষ', 'Room',
        'ভবন', 'Building', 0, 'নিচতলা', 'Ground floor', 'R-01'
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
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: aal1 was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Expected MFA_REQUIRED: ' || sqlerrm;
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
      perform public.save_staff_test(
        p_hospital_id => hospital_b,
        p_test_id => null,
        p_department_id => department_b,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: another hospital was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Expected HOSPITAL_ACCESS_REQUIRED: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_b,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: another hospital department was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'DEPARTMENT_NOT_FOUND', 'Expected DEPARTMENT_NOT_FOUND: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => room_b,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: another hospital room was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'ROOM_NOT_FOUND', 'Expected ROOM_NOT_FOUND: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => room_b,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: another hospital payment room was accepted.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'ROOM_NOT_FOUND', 'Expected ROOM_NOT_FOUND: ' || sqlerrm;
    end;

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => null,
      p_department_id => department_a,
      p_room_id => room_a,
      p_payment_room_id => room_a,
      p_slug => 'save-test',
      p_name_bn => '  পরীক্ষা  ',
      p_name_en => '  Test  ',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => 'Explanation',
      p_operating_hours_bn => 'সকাল ৮টা–দুপুর ২টা',
      p_operating_hours_en => '8 am–2 pm',
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => null,
      p_report_delivery_en => null,
      p_fasting_required => true,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => 'paid',
      p_cost_amount => 150.00,
      p_price_source => 'Demo fee list',
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => null
    );

    saved_test_id := (result ->> 'test_id')::uuid;
    original_result := result;

    assert saved_test_id is not null, 'Creation must return a test ID.';
    assert result ->> 'hospital_id' = hospital_a::text, 'Wrong hospital.';
    assert result ->> 'revision' = '0', 'Creation must start at zero.';
    assert result ->> 'name_bn' = 'পরীক্ষা', 'Bangla name was not trimmed.';
    assert result ->> 'name_en' = 'Test', 'English name was not trimmed.';
    assert result ->> 'room_id' = room_a::text, 'The room must be linked.';
    assert result ->> 'fasting_required' = 'true', 'Fasting must be stored.';
    assert result -> 'token_required' = 'null'::jsonb,
      'Unknown token rules must stay null.';
    assert result -> 'price_verified_at' = 'null'::jsonb,
      'An unconfirmed price must be stored as unverified.';

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: duplicate slug was accepted.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'TEST_SLUG_CONFLICT', 'Expected TEST_SLUG_CONFLICT: ' || sqlerrm;
    end;

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => saved_test_id,
      p_department_id => department_a,
      p_room_id => room_a,
      p_payment_room_id => room_a,
      p_slug => 'save-test',
      p_name_bn => 'পরীক্ষা',
      p_name_en => 'Test',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => 'Explanation',
      p_operating_hours_bn => 'সকাল ৮টা–দুপুর ২টা',
      p_operating_hours_en => '8 am–2 pm',
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => null,
      p_report_delivery_en => null,
      p_fasting_required => true,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => 'paid',
      p_cost_amount => 150.00,
      p_price_source => 'Demo fee list',
      p_price_verified => true,
      p_is_active => true,
      p_expected_revision => 0
    );

    verified_result := result;

    assert result ->> 'revision' = '1', 'Verification must advance revision.';
    assert (result ->> 'price_verified_at')::timestamptz <= clock_timestamp(),
      'The database clock must set the verification time.';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => saved_test_id,
      p_department_id => department_a,
      p_room_id => room_a,
      p_payment_room_id => room_a,
      p_slug => 'save-test',
      p_name_bn => 'পরীক্ষা',
      p_name_en => 'Test',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => 'Updated explanation',
      p_operating_hours_bn => 'সকাল ৮টা–দুপুর ২টা',
      p_operating_hours_en => '8 am–2 pm',
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => null,
      p_report_delivery_en => null,
      p_fasting_required => true,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => 'paid',
      p_cost_amount => 150.00,
      p_price_source => 'Demo fee list',
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => 1
    );

    assert result ->> 'revision' = '2', 'Edit must advance revision.';
    assert result -> 'price_verified_at' = verified_result -> 'price_verified_at',
      'An unchanged price must keep its verification time.';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => saved_test_id,
      p_department_id => department_a,
      p_room_id => room_a,
      p_payment_room_id => room_a,
      p_slug => 'save-test',
      p_name_bn => 'পরীক্ষা',
      p_name_en => 'Test',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => 'Updated explanation',
      p_operating_hours_bn => 'সকাল ৮টা–দুপুর ২টা',
      p_operating_hours_en => '8 am–2 pm',
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => null,
      p_report_delivery_en => null,
      p_fasting_required => true,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => 'paid',
      p_cost_amount => 150.00,
      p_price_source => 'Demo fee list',
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => 2
    );

    assert result ->> 'revision' = '2',
      'An unchanged save must retain its revision.';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => saved_test_id,
      p_department_id => department_a,
      p_room_id => room_a,
      p_payment_room_id => room_a,
      p_slug => 'save-test',
      p_name_bn => 'পরীক্ষা',
      p_name_en => 'Test',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => 'Updated explanation',
      p_operating_hours_bn => 'সকাল ৮টা–দুপুর ২টা',
      p_operating_hours_en => '8 am–2 pm',
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => null,
      p_report_delivery_en => null,
      p_fasting_required => true,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => 'paid',
      p_cost_amount => 200.00,
      p_price_source => 'Demo fee list',
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => 2
    );

    assert result ->> 'revision' = '3', 'A price change must advance revision.';
    assert result -> 'price_verified_at' = 'null'::jsonb,
      'A changed price without confirmation must become unverified.';

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => saved_test_id,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => 'Test',
        p_explanation_bn => 'ব্যাখ্যা',
        p_explanation_en => 'Explanation',
        p_operating_hours_bn => null,
        p_operating_hours_en => null,
        p_sample_collection_hours_bn => null,
        p_sample_collection_hours_en => null,
        p_report_delivery_bn => null,
        p_report_delivery_en => null,
        p_fasting_required => null,
        p_token_required => null,
        p_appointment_required => null,
        p_cost_type => null,
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => 2
      );
      raise exception 'FAIL: stale revision was accepted.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'TEST_CHANGE_CONFLICT', 'Expected TEST_CHANGE_CONFLICT: ' || sqlerrm;
    end;

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => saved_test_id,
      p_department_id => department_a,
      p_room_id => room_a,
      p_payment_room_id => room_a,
      p_slug => 'save-test',
      p_name_bn => 'পরীক্ষা',
      p_name_en => 'Test',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => 'Updated explanation',
      p_operating_hours_bn => 'সকাল ৮টা–দুপুর ২টা',
      p_operating_hours_en => '8 am–2 pm',
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => null,
      p_report_delivery_en => null,
      p_fasting_required => true,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => 'paid',
      p_cost_amount => 200.00,
      p_price_source => 'Demo fee list',
      p_price_verified => false,
      p_is_active => false,
      p_expected_revision => 3
    );

    assert result ->> 'revision' = '4'
      and result ->> 'is_active' = 'false',
      'Deactivation must advance revision.';

    begin
      update public.tests
      set name_en = 'Direct update'
      where test_id = saved_test_id;

      raise exception 'FAIL: direct update was accepted.';
    exception
      when insufficient_privilege then
        null;
    end;

    execute 'reset role';

    assert (
      select count(*) = 5
      from sebapath_private.test_audit_log
      where test_id = saved_test_id
    ), 'Creation, verification, two edits and deactivation should be audited.';

    assert exists (
      select 1
      from sebapath_private.test_audit_log
      where test_id = saved_test_id
        and actor_user_id = admin_id
        and hospital_id = hospital_a
        and previous_value is null
        and next_value = original_result
    ), 'Creation audit must record the caller and saved values.';

    assert exists (
      select 1
      from sebapath_private.test_audit_log
      where test_id = saved_test_id
        and previous_value ->> 'revision' = '3'
        and next_value ->> 'revision' = '4'
        and next_value ->> 'is_active' = 'false'
    ), 'Update audit must preserve before and after values.';

    assert (
      select revision = 4
        and explanation_en = 'Updated explanation'
        and cost_amount = 200.00
        and price_verified_at is null
        and not is_active
      from public.tests
      where test_id = saved_test_id
    ), 'Rejected saves must not change the stored test.';

    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';

    assert not exists (
      select 1 from public.tests where test_id = saved_test_id
    ), 'Visitors must not see the deactivated test.';

    execute 'reset role';

    completed := true;
    raise exception using
      errcode = 'ZX001',
      message = 'TEST_SAVE_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'TEST_SAVE_TEST_ROLLBACK' then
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
    select 1 from public.tests where hospital_id in (hospital_a, hospital_b)
  ), 'Test records must be rolled back.';

  assert not exists (
    select 1 from public.rooms where hospital_id in (hospital_a, hospital_b)
  ), 'Test rooms must be rolled back.';

  assert not exists (
    select 1 from public.departments where hospital_id in (hospital_a, hospital_b)
  ), 'Test departments must be rolled back.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a, hospital_b)
  ), 'Test hospitals must be rolled back.';

  assert not exists (
    select 1 from sebapath_private.test_audit_log
    where hospital_id in (hospital_a, hospital_b)
  ), 'Test audit records must be rolled back.';

  raise notice
    'PASS: test saves, MFA, isolation, price verification, revisions, audit records and cleanup';
end;
$test$;
