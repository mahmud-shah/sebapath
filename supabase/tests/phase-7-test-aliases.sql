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
  english_alias_id uuid := gen_random_uuid();
  bangla_alias_id uuid := gen_random_uuid();
  loaded jsonb;
  saved jsonb;
  original_list jsonb;
  current_list jsonb;
  invalid_input jsonb;
  audit_count integer;
  completed boolean := false;
  save_signature text := 'public.save_staff_test_aliases(uuid,uuid,jsonb,jsonb)';
  get_signature text := 'public.get_staff_test_aliases(uuid,uuid)';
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
      format('%s must not save aliases.', role_name);
    assert not has_function_privilege(role_name, get_signature, 'execute'),
      format('%s must not load staff aliases.', role_name);
  end loop;

  assert has_function_privilege('authenticated', save_signature, 'execute')
    and has_function_privilege('authenticated', get_signature, 'execute'),
    'Authenticated users must be able to call the alias functions.';

  assert not has_function_privilege(
    'authenticated', 'sebapath_private.list_test_aliases(uuid,uuid)', 'execute'
  ), 'The private alias helper must not be callable directly.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(role_name, 'public.test_aliases', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.test_aliases', 'UPDATE')
      and not has_table_privilege(role_name, 'public.test_aliases', 'DELETE')
      and not has_table_privilege(role_name, 'public.test_aliases', 'TRUNCATE'),
      format('%s must not write aliases directly.', role_name);
  end loop;

  assert has_table_privilege('anon', 'public.test_aliases', 'SELECT'),
    'Patients must still be able to read aliases for search.';

  assert not exists (
    select 1 from sebapath_private.test_alias_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'Audit fixtures must not exist yet.';

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values (
      test_user_id,
      'test-aliases-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'aliases-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Aliases A', true, true),
      (hospital_b_id, 'aliases-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Aliases B', true, true);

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
       'সিবিসি', 'CBC', 'ব্যাখ্যা', 'Explanation');

    insert into public.test_aliases (alias_id, hospital_id, test_id, alias, language)
    values
      (english_alias_id, hospital_a_id, test_a_id, 'cbc', 'en'),
      (bangla_alias_id, hospital_a_id, test_a_id, 'সিবিসি', 'bn'),
      (gen_random_uuid(), hospital_b_id, test_b_id, 'other hospital', 'en');

    original_list := jsonb_build_array(
      jsonb_build_object('alias_id', bangla_alias_id, 'alias', 'সিবিসি', 'language', 'bn'),
      jsonb_build_object('alias_id', english_alias_id, 'alias', 'cbc', 'language', 'en')
    );

    perform set_config('request.jwt.claim.sub', test_user_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_test_aliases(hospital_a_id, test_a_id);
      raise exception 'FAIL: aal1 alias loading was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Alias loading must require MFA.';
    end;

    begin
      perform public.save_staff_test_aliases(hospital_a_id, test_a_id, original_list, '[]');
      raise exception 'FAIL: aal1 alias saving was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Alias saving must require MFA.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_test_aliases(hospital_a_id, test_a_id);
      raise exception 'FAIL: an unassigned account loaded aliases.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not grant access.';
    end;

    begin
      perform public.save_staff_test_aliases(hospital_a_id, test_a_id, original_list, '[]');
      raise exception 'FAIL: an unassigned account saved aliases.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not allow saving.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    loaded := public.get_staff_test_aliases(hospital_a_id, test_a_id);

    assert loaded = jsonb_build_object(
      'user_id', test_user_id,
      'hospital_id', hospital_a_id,
      'test_id', test_a_id,
      'aliases', original_list
    ), 'Loading must return the caller, test and aliases with Bangla first.';

    begin
      perform public.get_staff_test_aliases(null, test_a_id);
      raise exception 'FAIL: a null hospital was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_TEST_ALIASES_QUERY', 'A null hospital must be rejected.';
    end;

    begin
      perform public.get_staff_test_aliases(hospital_a_id, test_b_id);
      raise exception 'FAIL: another hospital''s test was loaded.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must not load.';
    end;

    begin
      perform public.get_staff_test_aliases(hospital_b_id, test_b_id);
      raise exception 'FAIL: an unassigned hospital was loaded.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Hospital A must not authorize Hospital B.';
    end;

    begin
      insert into public.test_aliases (hospital_id, test_id, alias, language)
      values (hospital_a_id, test_a_id, 'direct', 'en');
      raise exception 'FAIL: a direct alias insert was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    begin
      delete from public.test_aliases where test_id = test_a_id;
      raise exception 'FAIL: a direct alias delete was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    saved := public.save_staff_test_aliases(
      hospital_a_id,
      test_a_id,
      original_list,
      jsonb_build_array(
        jsonb_build_object('alias', '  CBC  ', 'language', 'en'),
        jsonb_build_object('alias', ' rokter cbc ', 'language', 'banglish'),
        jsonb_build_object('alias', 'রক্তের সিবিসি', 'language', 'bn')
      )
    );

    assert saved ->> 'hospital_id' = hospital_a_id::text
      and saved ->> 'test_id' = test_a_id::text
      and not saved ? 'user_id',
      'A save must identify the hospital and test only.';

    assert jsonb_array_length(saved -> 'aliases') = 3,
      'Removed aliases must be deleted and new aliases inserted.';

    assert saved #>> '{aliases,0,alias}' = 'রক্তের সিবিসি'
      and saved #>> '{aliases,0,language}' = 'bn'
      and saved #>> '{aliases,1,alias}' = 'CBC'
      and saved #>> '{aliases,1,language}' = 'en'
      and saved #>> '{aliases,2,alias}' = 'rokter cbc'
      and saved #>> '{aliases,2,language}' = 'banglish',
      'Saved aliases must be trimmed and ordered Bangla, English, Banglish.';

    assert saved #>> '{aliases,1,alias_id}' = english_alias_id::text,
      'Changing only the letter case must keep the existing alias row.';

    assert not exists (
      select 1 from jsonb_array_elements(saved -> 'aliases') as item
      where item.value ->> 'alias_id' = bangla_alias_id::text
    ), 'A removed alias must be deleted.';

    current_list := saved -> 'aliases';

    assert public.get_staff_test_aliases(hospital_a_id, test_a_id) -> 'aliases' = current_list,
      'Loading after a save must return the saved list.';

    begin
      perform public.save_staff_test_aliases(hospital_a_id, test_a_id, original_list, '[]');
      raise exception 'FAIL: a stale alias list was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'TEST_ALIASES_CHANGE_CONFLICT', 'A stale list must conflict.';
    end;

    assert public.get_staff_test_aliases(hospital_a_id, test_a_id) -> 'aliases' = current_list,
      'A conflicting save must not change aliases.';

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.test_alias_audit_log
    where test_id = test_a_id;

    assert audit_count = 1, 'One save must write one audit record.';

    assert exists (
      select 1 from sebapath_private.test_alias_audit_log
      where test_id = test_a_id
        and hospital_id = hospital_a_id
        and actor_user_id = test_user_id
        and previous_value = (
          select jsonb_agg(item.value order by (item.value ->> 'alias_id')::uuid)
          from jsonb_array_elements(original_list) as item
        )
        and next_value = current_list
    ), 'The audit record must hold the actor and both lists.';

    execute 'set local role authenticated';

    saved := public.save_staff_test_aliases(
      hospital_a_id,
      test_a_id,
      current_list,
      jsonb_build_array(
        jsonb_build_object('alias', 'rokter cbc', 'language', 'banglish'),
        jsonb_build_object('alias', 'CBC', 'language', 'en'),
        jsonb_build_object('alias', 'রক্তের সিবিসি', 'language', 'bn')
      )
    );

    assert saved -> 'aliases' = current_list,
      'An unchanged list in another order must return the current aliases.';

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.test_alias_audit_log
    where test_id = test_a_id;

    assert audit_count = 1, 'An unchanged save must not write an audit record.';

    execute 'set local role authenticated';

    saved := public.save_staff_test_aliases(
      hospital_a_id,
      test_a_id,
      current_list,
      jsonb_build_array(
        jsonb_build_object('alias', 'CBC', 'language', 'banglish'),
        jsonb_build_object('alias', 'rokter cbc', 'language', 'banglish'),
        jsonb_build_object('alias', 'রক্তের সিবিসি', 'language', 'bn')
      )
    );

    assert saved #>> '{aliases,1,alias}' = 'CBC'
      and saved #>> '{aliases,1,language}' = 'banglish'
      and saved #>> '{aliases,1,alias_id}' = english_alias_id::text,
      'A language change must update the existing alias.';

    current_list := saved -> 'aliases';

    foreach invalid_input in array array[
      'null'::jsonb,
      '{}'::jsonb,
      '[1]'::jsonb,
      '[{}]'::jsonb,
      '[{"alias":"x"}]'::jsonb,
      '[{"alias":"x","language":"hindi"}]'::jsonb,
      '[{"alias":"   ","language":"en"}]'::jsonb,
      '[{"alias":7,"language":"en"}]'::jsonb,
      '[{"alias":"x","language":"en","alias_id":"40000000-0000-4000-8000-000000000001"}]'::jsonb,
      '[{"alias":"cbc","language":"en"},{"alias":" CBC ","language":"bn"}]'::jsonb,
      jsonb_build_array(jsonb_build_object('alias', repeat('অ', 241), 'language', 'bn')),
      (select jsonb_agg(jsonb_build_object('alias', 'alias ' || n, 'language', 'en'))
       from generate_series(1, 21) as n)
    ] loop
      begin
        perform public.save_staff_test_aliases(
          hospital_a_id, test_a_id, current_list, invalid_input
        );
        raise exception 'FAIL: invalid aliases % were accepted.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_TEST_ALIASES_CHANGE',
            format('Invalid aliases %s must be rejected.', invalid_input);
      end;
    end loop;

    foreach invalid_input in array array[
      'null'::jsonb,
      '{}'::jsonb,
      '["x"]'::jsonb,
      '[{"alias_id":"not-a-uuid","alias":"cbc","language":"en"}]'::jsonb,
      '[{"alias_id":7,"alias":"cbc","language":"en"}]'::jsonb,
      jsonb_build_array(jsonb_build_object(
        'alias_id', english_alias_id, 'alias', 'cbc', 'language', 'en', 'extra', true
      ))
    ] loop
      begin
        perform public.save_staff_test_aliases(hospital_a_id, test_a_id, invalid_input, '[]');
        raise exception 'FAIL: invalid expected aliases % were accepted.', invalid_input;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_TEST_ALIASES_CHANGE',
            format('Invalid expected aliases %s must be rejected.', invalid_input);
      end;
    end loop;

    assert public.save_staff_test_aliases(
      hospital_a_id,
      test_a_id,
      (
        select jsonb_agg(
          item.value || jsonb_build_object('alias_id', upper(item.value ->> 'alias_id'))
        )
        from jsonb_array_elements(current_list) as item
      ),
      jsonb_build_array(
        jsonb_build_object('alias', 'CBC', 'language', 'banglish'),
        jsonb_build_object('alias', 'rokter cbc', 'language', 'banglish'),
        jsonb_build_object('alias', 'রক্তের সিবিসি', 'language', 'bn')
      )
    ) -> 'aliases' = current_list,
      'Expected alias IDs must match regardless of letter case.';

    begin
      perform public.save_staff_test_aliases(hospital_a_id, test_b_id, '[]', '[]');
      raise exception 'FAIL: another hospital''s test was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must not save.';
    end;

    begin
      perform public.save_staff_test_aliases(hospital_b_id, test_b_id, '[]', '[]');
      raise exception 'FAIL: an unassigned hospital was saved.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Hospital A must not authorize Hospital B.';
    end;

    saved := public.save_staff_test_aliases(hospital_a_id, test_a_id, current_list, '[]');

    assert saved -> 'aliases' = '[]'::jsonb, 'An empty list must remove every alias.';

    assert public.get_staff_test_aliases(hospital_a_id, test_a_id) -> 'aliases' = '[]'::jsonb,
      'Loading must return an empty array after every alias is removed.';

    saved := public.save_staff_test_aliases(
      hospital_a_id,
      test_a_id,
      '[]',
      '[{"alias":"cbc","language":"en"}]'
    );

    assert jsonb_array_length(saved -> 'aliases') = 1,
      'Aliases must be addable to a test that has none.';

    execute 'reset role';

    assert (
      select count(*) from public.test_aliases where test_id = test_b_id
    ) = 1, 'Hospital B aliases must be untouched.';

    execute 'set local role anon';

    assert (
      select count(*) from public.test_aliases where test_id = test_a_id
    ) = 1, 'Patients must see aliases saved by staff.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.save_staff_test_aliases(hospital_a_id, test_a_id, saved -> 'aliases', '[]');
      raise exception 'FAIL: a revoked admin saved aliases.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Revocation must stop alias saves.';
    end;

    execute 'reset role';

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (test_user_id, true, 0);

    execute 'set local role authenticated';

    assert jsonb_array_length(
      public.get_staff_test_aliases(hospital_b_id, test_b_id) -> 'aliases'
    ) = 1, 'A super admin must load aliases for any hospital.';

    begin
      perform public.get_staff_test_aliases(missing_hospital_id, test_a_id);
      raise exception 'FAIL: a missing hospital was loaded.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    begin
      perform public.save_staff_test_aliases(missing_hospital_id, test_a_id, '[]', '[]');
      raise exception 'FAIL: a missing hospital was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'TEST_ALIASES_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'TEST_ALIASES_TEST_ROLLBACK' then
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
    select 1 from public.test_aliases where test_id in (test_a_id, test_b_id)
  ), 'The test aliases must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.test_alias_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The audit records must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.super_admins where user_id = test_user_id
  ), 'The test super admin must have been rolled back.';

  raise notice
    'PASS: test alias loading and saving, MFA, isolation, conflicts, validation, audit and cleanup';
end;
$test$;
