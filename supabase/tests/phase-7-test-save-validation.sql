do $test$
declare
  admin_id uuid := gen_random_uuid();
  hospital_a uuid := gen_random_uuid();
  department_a uuid := gen_random_uuid();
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
      admin_id, admin_id::text || '@example.invalid', now(), false
    );

    insert into public.hospitals (
      hospital_id, slug, name_bn, name_en, is_demo, is_active
    )
    values (
      hospital_a, 'test-validation-' || hospital_a::text,
      'পরীক্ষামূলক হাসপাতাল', 'Test Validation', true, true
    );

    insert into public.departments (
      department_id, hospital_id, slug, name_bn, name_en
    )
    values (department_a, hospital_a, 'test-department', 'বিভাগ', 'Department');

    insert into public.hospital_admins (
      hospital_id, user_id, is_active
    )
    values (hospital_a, admin_id, true);

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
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
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => null,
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
      raise exception 'FAIL: accepted a missing department.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a missing department: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => null,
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
      raise exception 'FAIL: accepted a missing slug.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a missing slug: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'a',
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
      raise exception 'FAIL: accepted a one-character slug.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a one-character slug: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => repeat('a', 121),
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
      raise exception 'FAIL: accepted a 121-character slug.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a 121-character slug: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'Blood-Test',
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
      raise exception 'FAIL: accepted an uppercase slug.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for an uppercase slug: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'blood--test',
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
      raise exception 'FAIL: accepted a slug with a double hyphen.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a slug with a double hyphen: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => '   ',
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
      raise exception 'FAIL: accepted a blank Bangla name.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a blank Bangla name: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => null,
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
      raise exception 'FAIL: accepted a missing English name.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a missing English name: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => null,
        p_department_id => department_a,
        p_room_id => null,
        p_payment_room_id => null,
        p_slug => 'save-test',
        p_name_bn => 'পরীক্ষা',
        p_name_en => repeat('a', 241),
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
      raise exception 'FAIL: accepted a 241-character name.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a 241-character name: ' || sqlerrm;
    end;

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
        p_explanation_bn => ' ',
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
      raise exception 'FAIL: accepted a blank explanation.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a blank explanation: ' || sqlerrm;
    end;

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
        p_explanation_en => repeat('a', 3001),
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
      raise exception 'FAIL: accepted a 3001-character explanation.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a 3001-character explanation: ' || sqlerrm;
    end;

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
        p_operating_hours_bn => 'সকাল ৮টা',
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
      raise exception 'FAIL: accepted operating hours in one language.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for operating hours in one language: ' || sqlerrm;
    end;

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
        p_operating_hours_bn => ' ',
        p_operating_hours_en => ' ',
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
      raise exception 'FAIL: accepted blank operating hours.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for blank operating hours: ' || sqlerrm;
    end;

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
        p_operating_hours_bn => 'সকাল',
        p_operating_hours_en => repeat('a', 501),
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
      raise exception 'FAIL: accepted 501-character operating hours.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for 501-character operating hours: ' || sqlerrm;
    end;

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
        p_sample_collection_hours_en => '8 am',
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
      raise exception 'FAIL: accepted sample hours in one language.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for sample hours in one language: ' || sqlerrm;
    end;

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
        p_report_delivery_bn => 'পরের দিন',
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
      raise exception 'FAIL: accepted report delivery in one language.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for report delivery in one language: ' || sqlerrm;
    end;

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
        p_report_delivery_bn => 'পরের দিন',
        p_report_delivery_en => repeat('a', 1001),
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
      raise exception 'FAIL: accepted a 1001-character report delivery.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a 1001-character report delivery: ' || sqlerrm;
    end;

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
        p_cost_type => 'discounted',
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted an unknown cost type.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for an unknown cost type: ' || sqlerrm;
    end;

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
        p_cost_amount => 100,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted an amount without a cost type.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for an amount without a cost type: ' || sqlerrm;
    end;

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
        p_cost_type => 'free',
        p_cost_amount => 5,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a free test with a charge.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a free test with a charge: ' || sqlerrm;
    end;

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
        p_cost_type => 'free',
        p_cost_amount => null,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a free test without an amount.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a free test without an amount: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => 0,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a paid test costing zero.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a paid test costing zero: ' || sqlerrm;
    end;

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
        p_cost_type => 'subsidized',
        p_cost_amount => 0,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a subsidized test costing zero.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a subsidized test costing zero: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => -1,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a negative amount.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a negative amount: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => 10.005,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted an amount with three decimals.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for an amount with three decimals: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => 100000000,
        p_price_source => null,
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted an amount above the limit.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for an amount above the limit: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => 100,
        p_price_source => '  ',
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a blank price source.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a blank price source: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => 100,
        p_price_source => repeat('a', 1001),
        p_price_verified => false,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a 1001-character price source.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a 1001-character price source: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => 100,
        p_price_source => null,
        p_price_verified => true,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a verified price without a source.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a verified price without a source: ' || sqlerrm;
    end;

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
        p_cost_type => 'paid',
        p_cost_amount => null,
        p_price_source => 'Fee list',
        p_price_verified => true,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a verified price without an amount.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a verified price without an amount: ' || sqlerrm;
    end;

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
        p_price_source => 'Fee list',
        p_price_verified => true,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a verified price without a cost type.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a verified price without a cost type: ' || sqlerrm;
    end;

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
        p_is_active => null,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a missing active flag.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a missing active flag: ' || sqlerrm;
    end;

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
        p_price_verified => null,
        p_is_active => true,
        p_expected_revision => null
      );
      raise exception 'FAIL: accepted a missing verification flag.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a missing verification flag: ' || sqlerrm;
    end;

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
        p_expected_revision => 0
      );
      raise exception 'FAIL: accepted a new test with a revision.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a new test with a revision: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => gen_random_uuid(),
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
      raise exception 'FAIL: accepted an existing test without a revision.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for an existing test without a revision: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => gen_random_uuid(),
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
        p_expected_revision => -1
      );
      raise exception 'FAIL: accepted a negative revision.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a negative revision: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_test(
        p_hospital_id => hospital_a,
        p_test_id => gen_random_uuid(),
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
        p_expected_revision => 9007199254740992
      );
      raise exception 'FAIL: accepted a revision above the safe limit.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_TEST_CHANGE',
          'Unexpected rejection for a revision above the safe limit: ' || sqlerrm;
    end;

    execute 'reset role';

    assert not exists (
      select 1 from public.tests where hospital_id = hospital_a
    ), 'Rejected changes must not create tests.';

    assert not exists (
      select 1 from sebapath_private.test_audit_log where hospital_id = hospital_a
    ), 'Rejected changes must not create audit records.';

    execute 'set local role authenticated';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => null,
      p_department_id => department_a,
      p_room_id => null,
      p_payment_room_id => null,
      p_slug => 'free-verified',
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
      p_cost_type => 'free',
      p_cost_amount => 0,
      p_price_source => 'Fee list',
      p_price_verified => true,
      p_is_active => true,
      p_expected_revision => null
    );

    assert result ->> 'cost_amount' = '0' and result -> 'price_verified_at' <> 'null'::jsonb,
      'Expected to accept a verified free test.';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => null,
      p_department_id => department_a,
      p_room_id => null,
      p_payment_room_id => null,
      p_slug => 'subsidized-unknown',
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
      p_cost_type => 'subsidized',
      p_cost_amount => null,
      p_price_source => null,
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => null
    );

    assert result -> 'cost_amount' = 'null'::jsonb and result -> 'price_verified_at' = 'null'::jsonb,
      'Expected to accept a subsidized test with an unknown amount.';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => null,
      p_department_id => department_a,
      p_room_id => null,
      p_payment_room_id => null,
      p_slug => 'paid-unverified',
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
      p_cost_type => 'paid',
      p_cost_amount => 99999999.99,
      p_price_source => null,
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => null
    );

    assert (result ->> 'cost_amount')::numeric = 99999999.99 and result -> 'price_verified_at' = 'null'::jsonb,
      'Expected to accept an unverified paid amount.';

    result := public.save_staff_test(
      p_hospital_id => hospital_a,
      p_test_id => null,
      p_department_id => department_a,
      p_room_id => null,
      p_payment_room_id => null,
      p_slug => 'boundary-lengths',
      p_name_bn => repeat('a', 240),
      p_name_en => 'Test',
      p_explanation_bn => 'ব্যাখ্যা',
      p_explanation_en => repeat('a', 3000),
      p_operating_hours_bn => null,
      p_operating_hours_en => null,
      p_sample_collection_hours_bn => null,
      p_sample_collection_hours_en => null,
      p_report_delivery_bn => repeat('a', 1000),
      p_report_delivery_en => repeat('a', 1000),
      p_fasting_required => null,
      p_token_required => null,
      p_appointment_required => null,
      p_cost_type => null,
      p_cost_amount => null,
      p_price_source => repeat('a', 1000),
      p_price_verified => false,
      p_is_active => true,
      p_expected_revision => null
    );

    assert char_length(result ->> 'name_bn') = 240,
      'Expected to accept maximum text lengths.';

    execute 'reset role';

    assert (
      select count(*) = 4
      from public.tests
      where hospital_id = hospital_a
    ), 'Each accepted boundary case must create one test.';

    completed := true;
    raise exception using
      errcode = 'ZX001',
      message = 'TEST_VALIDATION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'TEST_VALIDATION_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The original role must be restored.';

  assert not exists (
    select 1 from public.tests where hospital_id = hospital_a
  ), 'Test records must be rolled back.';

  assert not exists (
    select 1 from sebapath_private.test_audit_log where hospital_id = hospital_a
  ), 'Test audit records must be rolled back.';

  assert not exists (
    select 1 from public.hospitals where hospital_id = hospital_a
  ), 'The test hospital must be rolled back.';

  assert not exists (
    select 1 from auth.users where id = admin_id
  ), 'The test account must be rolled back.';

  raise notice
    'PASS: test save validation rejects 37 invalid inputs and accepts 4 boundary cases';
end;
$test$;
