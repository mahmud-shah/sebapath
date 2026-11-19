do $test$
declare
  test_user_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  department_a_id uuid := gen_random_uuid();
  department_b_id uuid := gen_random_uuid();
  test_a_id uuid := gen_random_uuid();
  test_b_id uuid := gen_random_uuid();
  first_step_id uuid := 'f6000000-0000-4000-8000-000000000002';
  second_step_id uuid := 'f6000000-0000-4000-8000-000000000001';
  saved jsonb;
  original_list jsonb;
  current_list jsonb;
  invalid_input jsonb;
  audit_count integer;
  completed boolean := false;
  save_signature text := 'public.save_staff_test_preparations(uuid,uuid,jsonb,jsonb)';
  get_signature text := 'public.get_staff_test_preparations(uuid,uuid)';
  role_name text;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(role_name, save_signature, 'execute'),
      format('%s must not save preparation steps.', role_name);
    assert not has_function_privilege(role_name, get_signature, 'execute'),
      format('%s must not load staff preparation steps.', role_name);
  end loop;

  assert has_function_privilege('authenticated', save_signature, 'execute')
    and has_function_privilege('authenticated', get_signature, 'execute'),
    'Authenticated users must be able to call the preparation functions.';

  assert not has_function_privilege(
    'authenticated', 'sebapath_private.list_test_preparations(uuid,uuid)', 'execute'
  ), 'The private preparation helper must not be callable directly.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(role_name, 'public.test_preparations', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.test_preparations', 'UPDATE')
      and not has_table_privilege(role_name, 'public.test_preparations', 'DELETE')
      and not has_table_privilege(role_name, 'public.test_preparations', 'TRUNCATE'),
      format('%s must not write preparation steps directly.', role_name);
  end loop;

  assert has_table_privilege('anon', 'public.test_preparations', 'SELECT'),
    'Patients must still be able to read preparation steps.';

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values (
      test_user_id,
      'test-preparations-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'preparations-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Preparations A', true, true),
      (hospital_b_id, 'preparations-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Preparations B', true, true);

    insert into public.departments (department_id, hospital_id, slug, name_bn, name_en)
    values
      (department_a_id, hospital_a_id, 'pathology', 'প্যাথলজি', 'Pathology'),
      (department_b_id, hospital_b_id, 'pathology', 'প্যাথলজি', 'Pathology');

    insert into public.tests (
      test_id, hospital_id, department_id, slug,
      name_bn, name_en, explanation_bn, explanation_en
    )
    values
      (test_a_id, hospital_a_id, department_a_id, 'glucose',
       'গ্লুকোজ', 'Glucose', 'ব্যাখ্যা', 'Explanation'),
      (test_b_id, hospital_b_id, department_b_id, 'glucose',
       'গ্লুকোজ', 'Glucose', 'ব্যাখ্যা', 'Explanation');

    insert into public.test_preparations (
      preparation_id, hospital_id, test_id, instruction_bn, instruction_en, display_order
    )
    values
      (second_step_id, hospital_a_id, test_a_id, 'সকালে আসুন', 'Come in the morning', 2),
      (first_step_id, hospital_a_id, test_a_id, 'রাতে খাবার খান', 'Eat dinner', 1),
      (gen_random_uuid(), hospital_b_id, test_b_id, 'অন্য', 'Other', 1);

    original_list := jsonb_build_array(
      jsonb_build_object(
        'preparation_id', first_step_id,
        'instruction_bn', 'রাতে খাবার খান',
        'instruction_en', 'Eat dinner'
      ),
      jsonb_build_object(
        'preparation_id', second_step_id,
        'instruction_bn', 'সকালে আসুন',
        'instruction_en', 'Come in the morning'
      )
    );

    perform set_config('request.jwt.claim.sub', test_user_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_test_preparations(hospital_a_id, test_a_id);
      raise exception 'FAIL: aal1 loading was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Loading must require MFA.';
    end;

    begin
      perform public.save_staff_test_preparations(hospital_a_id, test_a_id, original_list, '[]');
      raise exception 'FAIL: aal1 saving was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Saving must require MFA.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.save_staff_test_preparations(hospital_a_id, test_a_id, original_list, '[]');
      raise exception 'FAIL: an unassigned account saved preparation steps.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not allow saving.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_test_preparations(hospital_a_id, test_a_id) = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'test_id', test_a_id,
      'preparations', original_list
    ), 'Loading must return the steps in display order.';

    begin
      perform public.get_staff_test_preparations(hospital_a_id, null);
      raise exception 'FAIL: a null test was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_TEST_PREPARATIONS_QUERY', 'A null test must be rejected.';
    end;

    begin
      perform public.get_staff_test_preparations(hospital_a_id, test_b_id);
      raise exception 'FAIL: another hospital''s test was loaded.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must not load.';
    end;

    begin
      perform public.get_staff_test_preparations(hospital_b_id, test_b_id);
      raise exception 'FAIL: an unassigned hospital was loaded.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Hospital A must not authorize Hospital B.';
    end;

    begin
      update public.test_preparations set instruction_en = 'Direct' where test_id = test_a_id;
      raise exception 'FAIL: a direct update was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    begin
      perform public.save_staff_test_preparations(
        hospital_a_id,
        test_a_id,
        jsonb_build_array(original_list -> 1, original_list -> 0),
        '[]'
      );
      raise exception 'FAIL: a list loaded in another order was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'TEST_PREPARATIONS_CHANGE_CONFLICT',
          'The loaded order must match the current order.';
    end;

    saved := public.save_staff_test_preparations(
      hospital_a_id,
      test_a_id,
      original_list,
      jsonb_build_array(
        jsonb_build_object('instruction_bn', ' সকালে আসুন ', 'instruction_en', 'Come in the morning'),
        jsonb_build_object('instruction_bn', 'রাত ১০টার পর কিছু খাবেন না', 'instruction_en', 'Do not eat after 10 pm')
      )
    );

    assert saved ->> 'hospital_id' = hospital_a_id::text
      and saved ->> 'test_id' = test_a_id::text
      and not saved ? 'user_id',
      'A save must identify the hospital and test only.';

    assert jsonb_array_length(saved -> 'preparations') = 2
      and saved #>> '{preparations,0,instruction_bn}' = 'সকালে আসুন'
      and saved #>> '{preparations,1,instruction_en}' = 'Do not eat after 10 pm',
      'Saved steps must be trimmed and keep the submitted order.';

    assert (
      select array_agg(display_order order by display_order)
      from public.test_preparations
      where test_id = test_a_id
    ) = array[1, 2], 'Steps must be numbered from one without gaps.';

    current_list := saved -> 'preparations';

    assert public.get_staff_test_preparations(hospital_a_id, test_a_id) -> 'preparations' = current_list,
      'Loading after a save must return the saved list.';

    begin
      perform public.save_staff_test_preparations(hospital_a_id, test_a_id, original_list, '[]');
      raise exception 'FAIL: a stale list was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'TEST_PREPARATIONS_CHANGE_CONFLICT', 'A stale list must conflict.';
    end;

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.test_preparation_audit_log
    where test_id = test_a_id;

    assert audit_count = 1, 'One save must write one audit record.';

    assert exists (
      select 1 from sebapath_private.test_preparation_audit_log
      where test_id = test_a_id
        and hospital_id = hospital_a_id
        and actor_user_id = test_user_id
        and previous_value = original_list
        and next_value = current_list
    ), 'The audit record must hold the actor and both lists.';

    execute 'set local role authenticated';

    saved := public.save_staff_test_preparations(
      hospital_a_id,
      test_a_id,
      current_list,
      (select jsonb_agg(item.value - 'preparation_id' order by item.position)
       from jsonb_array_elements(current_list) with ordinality as item(value, position))
    );

    assert saved -> 'preparations' = current_list,
      'An unchanged list must keep the existing steps.';

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.test_preparation_audit_log
    where test_id = test_a_id;

    assert audit_count = 1, 'An unchanged save must not write an audit record.';

    execute 'set local role authenticated';

    saved := public.save_staff_test_preparations(
      hospital_a_id,
      test_a_id,
      current_list,
      jsonb_build_array(
        (current_list -> 1) - 'preparation_id',
        (current_list -> 0) - 'preparation_id'
      )
    );

    assert saved #>> '{preparations,0,instruction_en}' = 'Do not eat after 10 pm'
      and saved #>> '{preparations,1,instruction_en}' = 'Come in the morning',
      'Reordering must be saved as a change.';

    current_list := saved -> 'preparations';

    foreach invalid_input in array array[
      'null'::jsonb,
      '{}'::jsonb,
      '[1]'::jsonb,
      '[{}]'::jsonb,
      '[{"instruction_bn":"x"}]'::jsonb,
      '[{"instruction_bn":"x","instruction_en":" "}]'::jsonb,
      '[{"instruction_bn":7,"instruction_en":"x"}]'::jsonb,
      '[{"instruction_bn":"x","instruction_en":"x","extra":true}]'::jsonb,
      jsonb_build_array(jsonb_build_object('instruction_bn', repeat('অ', 1501), 'instruction_en', 'x')),
      (select jsonb_agg(jsonb_build_object('instruction_bn', 'ধাপ ' || n, 'instruction_en', 'Step ' || n))
       from generate_series(1, 21) as n)
    ] loop
      begin
        perform public.save_staff_test_preparations(
          hospital_a_id, test_a_id, current_list, invalid_input
        );
        raise exception 'FAIL: invalid steps % were accepted.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_TEST_PREPARATIONS_CHANGE',
            format('Invalid steps %s must be rejected.', invalid_input);
      end;
    end loop;

    foreach invalid_input in array array[
      'null'::jsonb,
      '["x"]'::jsonb,
      '[{"preparation_id":"not-a-uuid","instruction_bn":"x","instruction_en":"x"}]'::jsonb,
      jsonb_build_array((current_list -> 0) || '{"extra":true}'::jsonb)
    ] loop
      begin
        perform public.save_staff_test_preparations(hospital_a_id, test_a_id, invalid_input, '[]');
        raise exception 'FAIL: invalid expected steps % were accepted.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_TEST_PREPARATIONS_CHANGE',
            format('Invalid expected steps %s must be rejected.', invalid_input);
      end;
    end loop;

    assert jsonb_array_length(public.save_staff_test_preparations(
      hospital_a_id,
      test_a_id,
      current_list,
      jsonb_build_array(jsonb_build_object('instruction_bn', repeat('অ', 1500), 'instruction_en', 'x'))
    ) -> 'preparations') = 1, '1500 characters must be accepted.';

    current_list := public.get_staff_test_preparations(hospital_a_id, test_a_id) -> 'preparations';

    begin
      perform public.save_staff_test_preparations(hospital_a_id, test_b_id, '[]', '[]');
      raise exception 'FAIL: another hospital''s test was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must not save.';
    end;

    saved := public.save_staff_test_preparations(hospital_a_id, test_a_id, current_list, '[]');

    assert saved -> 'preparations' = '[]'::jsonb, 'An empty list must remove every step.';

    execute 'reset role';

    assert (
      select count(*) from public.test_preparations where test_id = test_b_id
    ) = 1, 'Hospital B steps must be untouched.';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.save_staff_test_preparations(hospital_a_id, test_a_id, '[]', '[]');
      raise exception 'FAIL: a revoked admin saved preparation steps.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Revocation must stop saves.';
    end;

    execute 'reset role';

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (test_user_id, true, 0);

    execute 'set local role authenticated';

    assert jsonb_array_length(
      public.get_staff_test_preparations(hospital_b_id, test_b_id) -> 'preparations'
    ) = 1, 'A super admin must load steps for any hospital.';

    begin
      perform public.save_staff_test_preparations(missing_hospital_id, test_a_id, '[]', '[]');
      raise exception 'FAIL: a missing hospital was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'TEST_PREPARATIONS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'TEST_PREPARATIONS_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The original database role must be restored.';

  assert not exists (select 1 from auth.users where id = test_user_id),
    'The test account must have been rolled back.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The test hospitals must have been rolled back.';

  assert not exists (
    select 1 from public.test_preparations where test_id in (test_a_id, test_b_id)
  ), 'The test steps must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.test_preparation_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The audit records must have been rolled back.';

  raise notice
    'PASS: test preparation loading and saving, MFA, isolation, order, conflicts, validation, audit and cleanup';
end;
$test$;
