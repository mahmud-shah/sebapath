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
  sibling_test_id uuid := gen_random_uuid();
  card_id uuid := 'c1000000-0000-4000-8000-000000000003';
  reports_id uuid := 'c1000000-0000-4000-8000-000000000001';
  slip_id uuid := 'c1000000-0000-4000-8000-000000000002';
  other_hospital_item_id uuid := 'c1000000-0000-4000-8000-000000000004';
  loaded jsonb;
  saved jsonb;
  invalid_input uuid[];
  case_number integer;
  audit_count integer;
  completed boolean := false;
  save_signature text := 'public.save_staff_test_checklist_items(uuid,uuid,uuid[],uuid[])';
  get_signature text := 'public.get_staff_test_checklist_items(uuid,uuid)';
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
      format('%s must not save test checklist items.', role_name);
    assert not has_function_privilege(role_name, get_signature, 'execute'),
      format('%s must not load staff test checklist items.', role_name);
  end loop;

  assert has_function_privilege('authenticated', save_signature, 'execute')
    and has_function_privilege('authenticated', get_signature, 'execute'),
    'Authenticated users must be able to call the test checklist item functions.';

  assert not has_function_privilege(
    'authenticated', 'sebapath_private.is_valid_item_id_list(uuid[])', 'execute'
  ), 'The private list check must not be callable directly.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(role_name, 'public.test_checklist_items', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.test_checklist_items', 'UPDATE')
      and not has_table_privilege(role_name, 'public.test_checklist_items', 'DELETE')
      and not has_table_privilege(role_name, 'public.test_checklist_items', 'TRUNCATE'),
      format('%s must not write test checklist items directly.', role_name);
  end loop;

  assert has_table_privilege('anon', 'public.test_checklist_items', 'SELECT'),
    'Patients must still be able to read the items linked to a test.';

  assert not exists (
    select 1 from sebapath_private.test_checklist_item_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'Audit fixtures must not exist yet.';

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values (
      test_user_id,
      'test-checklist-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'links-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Links A', true, true),
      (hospital_b_id, 'links-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Links B', true, true);

    insert into public.departments (department_id, hospital_id, slug, name_bn, name_en)
    values
      (department_a_id, hospital_a_id, 'pathology', 'প্যাথলজি', 'Pathology'),
      (department_b_id, hospital_b_id, 'pathology', 'প্যাথলজি', 'Pathology');

    insert into public.tests (
      test_id, hospital_id, department_id, slug,
      name_bn, name_en, explanation_bn, explanation_en
    )
    values
      (test_a_id, hospital_a_id, department_a_id, 'cbc',
       'সিবিসি', 'CBC', 'ব্যাখ্যা', 'Explanation'),
      (test_b_id, hospital_b_id, department_b_id, 'cbc',
       'সিবিসি', 'CBC', 'ব্যাখ্যা', 'Explanation'),
      (sibling_test_id, hospital_a_id, department_a_id, 'esr',
       'ইএসআর', 'ESR', 'ব্যাখ্যা', 'Explanation');

    insert into public.checklist_items (item_id, hospital_id, slug, name_bn, name_en, is_active)
    values
      (card_id, hospital_a_id, 'a-national-id-card', 'জাতীয় পরিচয়পত্র', 'National ID card', true),
      (reports_id, hospital_a_id, 'c-previous-reports', 'আগের রিপোর্ট', 'Previous reports', true),
      (slip_id, hospital_a_id, 'b-payment-slip', 'টাকা জমার রসিদ', 'Payment slip', false),
      (other_hospital_item_id, hospital_b_id, 'a-national-id-card',
       'জাতীয় পরিচয়পত্র', 'National ID card', true);

    insert into public.test_checklist_items (hospital_id, test_id, item_id)
    values
      (hospital_a_id, test_a_id, card_id),
      (hospital_a_id, sibling_test_id, reports_id),
      (hospital_b_id, test_b_id, other_hospital_item_id);

    perform set_config('request.jwt.claim.sub', test_user_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_test_checklist_items(hospital_a_id, test_a_id);
      raise exception 'FAIL: aal1 loading was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Loading must require MFA.';
    end;

    begin
      perform public.save_staff_test_checklist_items(
        hospital_a_id, test_a_id, array[card_id], '{}'
      );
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
      perform public.get_staff_test_checklist_items(hospital_a_id, test_a_id);
      raise exception 'FAIL: an unassigned account loaded test checklist items.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not grant access.';
    end;

    begin
      perform public.save_staff_test_checklist_items(
        hospital_a_id, test_a_id, array[card_id], '{}'
      );
      raise exception 'FAIL: an unassigned account saved test checklist items.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not allow saving.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    loaded := public.get_staff_test_checklist_items(hospital_a_id, test_a_id);

    assert loaded = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'test_id', test_a_id,
      'items', jsonb_build_array(
        jsonb_build_object(
          'item_id', card_id, 'slug', 'a-national-id-card',
          'name_bn', 'জাতীয় পরিচয়পত্র', 'name_en', 'National ID card',
          'is_active', true, 'linked', true
        ),
        jsonb_build_object(
          'item_id', slip_id, 'slug', 'b-payment-slip',
          'name_bn', 'টাকা জমার রসিদ', 'name_en', 'Payment slip',
          'is_active', false, 'linked', false
        ),
        jsonb_build_object(
          'item_id', reports_id, 'slug', 'c-previous-reports',
          'name_bn', 'আগের রিপোর্ট', 'name_en', 'Previous reports',
          'is_active', true, 'linked', false
        )
      )
    ), 'Loading must return every hospital item by slug with its link state.';

    begin
      perform public.get_staff_test_checklist_items(null, test_a_id);
      raise exception 'FAIL: a null hospital was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_TEST_CHECKLIST_ITEMS_QUERY', 'A null hospital must be rejected.';
    end;

    begin
      perform public.get_staff_test_checklist_items(hospital_a_id, null);
      raise exception 'FAIL: a null test was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_TEST_CHECKLIST_ITEMS_QUERY', 'A null test must be rejected.';
    end;

    begin
      perform public.get_staff_test_checklist_items(hospital_a_id, test_b_id);
      raise exception 'FAIL: another hospital''s test was loaded.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must not load.';
    end;

    begin
      perform public.get_staff_test_checklist_items(hospital_b_id, test_b_id);
      raise exception 'FAIL: an unassigned hospital was loaded.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Hospital A must not authorize Hospital B.';
    end;

    begin
      insert into public.test_checklist_items (hospital_id, test_id, item_id)
      values (hospital_a_id, test_a_id, reports_id);
      raise exception 'FAIL: a direct link insert was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    begin
      delete from public.test_checklist_items where test_id = test_a_id;
      raise exception 'FAIL: a direct link delete was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    saved := public.save_staff_test_checklist_items(
      hospital_a_id, test_a_id, array[card_id], array[slip_id, reports_id]
    );

    assert saved = jsonb_build_object(
      'hospital_id', hospital_a_id,
      'test_id', test_a_id,
      'item_ids', jsonb_build_array(reports_id, slip_id)
    ), 'A save must replace the links and return the item IDs in order.';

    assert (
      select array_agg(item.value ->> 'item_id' order by item.value ->> 'slug')
      from jsonb_array_elements(
        public.get_staff_test_checklist_items(hospital_a_id, test_a_id) -> 'items'
      ) as item
      where (item.value -> 'linked')::boolean
    ) = array[slip_id::text, reports_id::text],
      'Loading after a save must show the new links, including the inactive item.';

    begin
      perform public.save_staff_test_checklist_items(
        hospital_a_id, test_a_id, array[card_id], '{}'
      );
      raise exception 'FAIL: a stale link list was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT', 'A stale list must conflict.';
    end;

    begin
      perform public.save_staff_test_checklist_items(
        hospital_a_id, test_a_id, array[reports_id], '{}'
      );
      raise exception 'FAIL: a partial expected list was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT',
          'An expected list missing a link must conflict.';
    end;

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.test_checklist_item_audit_log
    where test_id = test_a_id;

    assert audit_count = 1, 'One save must write one audit record.';

    assert exists (
      select 1 from sebapath_private.test_checklist_item_audit_log
      where test_id = test_a_id
        and hospital_id = hospital_a_id
        and actor_user_id = test_user_id
        and previous_value = jsonb_build_array(card_id)
        and next_value = jsonb_build_array(reports_id, slip_id)
    ), 'The audit record must hold the actor and both lists.';

    execute 'set local role authenticated';

    saved := public.save_staff_test_checklist_items(
      hospital_a_id, test_a_id, array[slip_id, reports_id], array[slip_id, reports_id]
    );

    assert saved -> 'item_ids' = jsonb_build_array(reports_id, slip_id),
      'An unchanged list in another order must return the current links.';

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.test_checklist_item_audit_log
    where test_id = test_a_id;

    assert audit_count = 1, 'An unchanged save must not write an audit record.';

    execute 'set local role authenticated';

    for case_number in 1..5 loop
      invalid_input := case case_number
        when 1 then null::uuid[]
        when 2 then array[card_id, card_id]
        when 3 then array[card_id, null]
        when 4 then array[array[card_id], array[slip_id]]
        else (select array_agg(gen_random_uuid()) from generate_series(1, 51))
      end;

      begin
        perform public.save_staff_test_checklist_items(
          hospital_a_id, test_a_id, array[reports_id, slip_id], invalid_input
        );
        raise exception 'FAIL: invalid item IDs % were accepted.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE',
            format('Invalid item IDs %s must be rejected.', invalid_input);
      end;

      begin
        perform public.save_staff_test_checklist_items(
          hospital_a_id, test_a_id, invalid_input, '{}'
        );
        raise exception 'FAIL: invalid expected item IDs % were accepted.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE',
            format('Invalid expected item IDs %s must be rejected.', invalid_input);
      end;
    end loop;

    for case_number in 1..2 loop
      invalid_input := case case_number
        when 1 then array[other_hospital_item_id]
        else array[card_id, gen_random_uuid()]
      end;

      begin
        perform public.save_staff_test_checklist_items(
          hospital_a_id, test_a_id, array[reports_id, slip_id], invalid_input
        );
        raise exception 'FAIL: an unknown item % was linked.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'CHECKLIST_ITEM_NOT_FOUND',
            format('Item IDs %s outside the hospital must be rejected.', invalid_input);
      end;
    end loop;

    assert public.get_staff_test_checklist_items(hospital_a_id, test_a_id) -> 'items'
      @> jsonb_build_array(
        jsonb_build_object('item_id', reports_id, 'linked', true),
        jsonb_build_object('item_id', slip_id, 'linked', true),
        jsonb_build_object('item_id', card_id, 'linked', false)
      ), 'Rejected saves must not change the links.';

    begin
      perform public.save_staff_test_checklist_items(hospital_a_id, test_b_id, '{}', '{}');
      raise exception 'FAIL: another hospital''s test was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must not save.';
    end;

    begin
      perform public.save_staff_test_checklist_items(hospital_b_id, test_b_id, '{}', '{}');
      raise exception 'FAIL: an unassigned hospital was saved.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Hospital A must not authorize Hospital B.';
    end;

    execute 'reset role';
    execute 'set local role anon';

    assert (
      select array_agg(link.item_id)
      from public.test_checklist_items as link
      where link.test_id = test_a_id
    ) = array[reports_id],
      'Patients must see active linked items and not the inactive one.';

    execute 'reset role';
    execute 'set local role authenticated';

    saved := public.save_staff_test_checklist_items(
      hospital_a_id, test_a_id, array[slip_id, reports_id], '{}'
    );

    assert saved -> 'item_ids' = '[]'::jsonb, 'An empty list must remove every link.';

    assert not exists (
      select 1
      from jsonb_array_elements(
        public.get_staff_test_checklist_items(hospital_a_id, test_a_id) -> 'items'
      ) as item
      where (item.value -> 'linked')::boolean
    ), 'Loading must show no links after every link is removed.';

    saved := public.save_staff_test_checklist_items(
      hospital_a_id, test_a_id, '{}', array[card_id]
    );

    assert saved -> 'item_ids' = jsonb_build_array(card_id),
      'Items must be linkable to a test that has none.';

    execute 'reset role';

    assert (
      select count(*) from public.test_checklist_items where test_id = test_b_id
    ) = 1, 'Hospital B links must be untouched.';

    assert (
      select array_agg(item_id) from public.test_checklist_items where test_id = sibling_test_id
    ) = array[reports_id], 'Links of other tests in the same hospital must be untouched.';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.save_staff_test_checklist_items(
        hospital_a_id, test_a_id, array[card_id], '{}'
      );
      raise exception 'FAIL: a revoked admin saved links.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Revocation must stop link saves.';
    end;

    execute 'reset role';

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_test_checklist_items(hospital_b_id, test_b_id) -> 'items'
      = jsonb_build_array(jsonb_build_object(
        'item_id', other_hospital_item_id, 'slug', 'a-national-id-card',
        'name_bn', 'জাতীয় পরিচয়পত্র', 'name_en', 'National ID card',
        'is_active', true, 'linked', true
      )), 'A super admin must load only the requested hospital''s items.';

    begin
      perform public.get_staff_test_checklist_items(missing_hospital_id, test_a_id);
      raise exception 'FAIL: a missing hospital was loaded.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    begin
      perform public.save_staff_test_checklist_items(missing_hospital_id, test_a_id, '{}', '{}');
      raise exception 'FAIL: a missing hospital was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'TEST_CHECKLIST_ITEMS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'TEST_CHECKLIST_ITEMS_TEST_ROLLBACK' then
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
    select 1 from public.test_checklist_items
    where test_id in (test_a_id, test_b_id, sibling_test_id)
  ), 'The test links must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.test_checklist_item_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The audit records must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.super_admins where user_id = test_user_id
  ), 'The test super admin must have been rolled back.';

  raise notice
    'PASS: test checklist item loading and saving, MFA, isolation, conflicts, validation, audit and cleanup';
end;
$test$;
