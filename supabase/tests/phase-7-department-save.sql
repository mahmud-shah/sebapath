do $test$
declare
  admin_id uuid := gen_random_uuid();
  super_id uuid := gen_random_uuid();
  ordinary_id uuid := gen_random_uuid();
  hospital_a uuid := gen_random_uuid();
  hospital_b uuid := gen_random_uuid();
  department_a uuid;
  second_department uuid;
  result jsonb;
  original_result jsonb;
  audit_count bigint;
  role_name text;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;
  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(
      role_name,
      'public.save_staff_department(uuid,uuid,text,text,text,boolean,bigint)',
      'EXECUTE'
    ), 'Unexpected department RPC grant for ' || role_name;
  end loop;

  assert has_function_privilege(
    'authenticated',
    'public.save_staff_department(uuid,uuid,text,text,text,boolean,bigint)',
    'EXECUTE'
  ), 'Authenticated users need RPC execution permission.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(role_name, 'public.departments', 'INSERT'),
      'A direct department insert grant remains.';
    assert not has_any_column_privilege(role_name, 'public.departments', 'UPDATE'),
      'A direct department update grant remains.';
    assert not has_table_privilege(role_name, 'public.departments', 'DELETE'),
      'A direct department delete grant remains.';
    assert not has_table_privilege(role_name, 'public.departments', 'TRUNCATE'),
      'A direct department truncate grant remains.';
    assert has_table_privilege(role_name, 'public.departments', 'SELECT'),
      'Department read privileges must be preserved.';
  end loop;

  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    assert not has_table_privilege(
      role_name, 'sebapath_private.department_audit_log', 'SELECT'
    ), 'Audit records must remain private.';
    assert not has_table_privilege(
      role_name, 'sebapath_private.department_audit_log', 'INSERT,UPDATE,DELETE,TRUNCATE'
    ), 'Untrusted audit writes must not be granted.';
  end loop;

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values
      (admin_id, admin_id::text || '@example.invalid', now(), false),
      (super_id, super_id::text || '@example.invalid', now(), false),
      (ordinary_id, ordinary_id::text || '@example.invalid', now(), false);

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a, 'save-a-' || hospital_a::text, 'পরীক্ষামূলক হাসপাতাল', 'Save test A', true, true),
      (hospital_b, 'save-b-' || hospital_b::text, 'পরীক্ষামূলক হাসপাতাল', 'Save test B', true, false);

    insert into public.hospital_admins (hospital_id, user_id, is_active)
    values (hospital_a, admin_id, true);
    insert into sebapath_private.super_admins (user_id, is_active)
    values (super_id, true);

    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"authenticated","aal":"aal2"}', true);
    execute 'set local role authenticated';
    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'বিভাগ', 'Department', true, null);
      raise exception 'FAIL: missing identity was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'AUTHENTICATION_REQUIRED', 'Expected missing-identity rejection.';
    end;
    execute 'reset role';

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal1'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'MFA_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', ordinary_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', ordinary_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_b, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(null, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, null, 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'x', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'UPPER', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'bad--slug', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, repeat('x', 81), 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', null, 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', '   ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', repeat('ক',161), 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', null, true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', '  ', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', repeat('x',161), true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', null, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 0);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, gen_random_uuid(), 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, gen_random_uuid(), 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, -1);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, gen_random_uuid(), 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 9007199254740992);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'INVALID_DEPARTMENT_CHANGE', 'Unexpected rejection: ' || sqlerrm;
    end;

    result := public.save_staff_department(hospital_a, null, 'test-department', '  পরীক্ষামূলক বিভাগ  ', '  Test Department  ', true, null);

    department_a := (result ->> 'department_id')::uuid;
    assert department_a is not null, 'Creation must return a department ID.';
    assert result ->> 'hospital_id' = hospital_a::text, 'Wrong hospital returned.';
    assert result ->> 'revision' = '0', 'Creation must start at revision zero.';
    assert result ->> 'name_en' = 'Test Department', 'Names must be trimmed.';
    assert result ->> 'name_bn' = 'পরীক্ষামূলক বিভাগ', 'Bangla names must be trimmed.';
    assert (result ->> 'is_active')::boolean, 'Active status was not saved.';
    original_result := result;

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'DEPARTMENT_SLUG_CONFLICT', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      perform public.save_staff_department(hospital_a, gen_random_uuid(), 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 0);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'DEPARTMENT_NOT_FOUND', 'Unexpected rejection: ' || sqlerrm;
    end;

    begin
      insert into public.departments (hospital_id, slug, name_bn, name_en) values (hospital_a, 'direct-insert', 'বিভাগ', 'Direct');
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        null;
    end;

    begin
      update public.departments set name_en = 'Direct' where department_id = department_a;
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        null;
    end;

    begin
      delete from public.departments where department_id = department_a;
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        null;
    end;

    begin
      truncate public.departments;
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        null;
    end;

    begin
      perform 1 from sebapath_private.department_audit_log;
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        null;
    end;

    result := public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Edited Department', true, 0);

    assert result ->> 'revision' = '1', 'Editing must increment the revision.';

    begin
      perform public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 0);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'DEPARTMENT_CHANGE_CONFLICT', 'Unexpected rejection: ' || sqlerrm;
    end;

    result := public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Edited Department', true, 1);

    assert result ->> 'revision' = '1', 'An unchanged save must retain its revision.';

    result := public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Edited Department', false, 1);

    assert result ->> 'revision' = '2' and result ->> 'is_active' = 'false',
      'Deactivation must be revision checked.';
    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.department_audit_log where department_id = department_a;
    assert audit_count = 3, 'Only creation, editing and deactivation should be audited.';
    assert exists (
      select 1 from sebapath_private.department_audit_log
      where department_id = department_a
        and actor_user_id = admin_id
        and hospital_id = hospital_a
        and previous_value is null
        and next_value = original_result
    ), 'The creation audit must record the authenticated actor and saved values.';
    assert exists (
      select 1 from sebapath_private.department_audit_log
      where department_id = department_a
        and previous_value ->> 'revision' = '1'
        and next_value ->> 'revision' = '2'
        and next_value ->> 'is_active' = 'false'
    ), 'The update audit must preserve before and after values.';

    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    assert not exists (
      select 1 from public.departments where department_id = department_a
    ), 'Visitors must not see a deactivated department.';
    execute 'reset role';

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    result := public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Edited Department', true, 2);

    assert result ->> 'revision' = '3', 'Reactivation must increment the revision.';

    result := public.save_staff_department(hospital_a, null, 'second-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);

    second_department := (result ->> 'department_id')::uuid;

    begin
      perform public.save_staff_department(hospital_a, department_a, 'second-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate 'P0001' then
        assert sqlerrm = 'DEPARTMENT_SLUG_CONFLICT', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';

    update auth.users set banned_until = now() + interval '1 hour' where id = admin_id;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';
    update auth.users set banned_until = null where id = admin_id;

    update auth.users set email_confirmed_at = null where id = admin_id;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';
    update auth.users set email_confirmed_at = now() where id = admin_id;

    update auth.users set is_anonymous = true where id = admin_id;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';
    update auth.users set is_anonymous = false where id = admin_id;

    update auth.users set deleted_at = now() where id = admin_id;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';
    update auth.users set deleted_at = null where id = admin_id;

    update public.hospital_admins set is_active = false, revision = revision + 1
    where user_id = admin_id and hospital_id = hospital_a;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', admin_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', super_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', super_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    result := public.save_staff_department(hospital_b, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);

    assert result ->> 'hospital_id' = hospital_b::text,
      'Super Admin must be able to manage an inactive hospital.';

    begin
      perform public.save_staff_department(hospital_b, department_a, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, 3);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '22023' then
        assert sqlerrm = 'DEPARTMENT_NOT_FOUND', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';
    update sebapath_private.super_admins set is_active = false, revision = revision + 1
    where user_id = super_id;

    perform set_config('request.jwt.claim.sub', super_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'role', 'authenticated', 'sub', super_id, 'aal', 'aal2'
    )::text, true);
    execute 'set local role authenticated';

    begin
      perform public.save_staff_department(hospital_a, null, 'test-department', 'পরীক্ষামূলক বিভাগ', 'Test Department', true, null);
      raise exception 'FAIL: expected rejection was not raised.';
    exception
      when sqlstate '42501' then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
    end;

    execute 'reset role';

    assert (
      select revision = 3 and slug = 'test-department' and is_active
      from public.departments where department_id = department_a
    ), 'Rejected saves must not change the department.';
    assert (
      select count(*) = 4 from sebapath_private.department_audit_log
      where department_id = department_a
    ), 'Rejected and unchanged saves must not add audit records.';

    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    assert exists (
      select 1 from public.departments where department_id = department_a
    ), 'Visitors must retain access to active departments in active hospitals.';
    assert not exists (
      select 1 from public.departments where hospital_id = hospital_b
    ), 'Visitors must not see departments in an inactive hospital.';
    execute 'reset role';

    completed := true;
    raise exception using errcode = 'ZX001', message = 'DEPARTMENT_SAVE_TEST_ROLLBACK';
  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'DEPARTMENT_SAVE_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The original role must be restored.';
  assert not exists (
    select 1 from auth.users where id in (admin_id, super_id, ordinary_id)
  ), 'Test accounts must be rolled back.';
  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a, hospital_b)
  ), 'Test hospitals must be rolled back.';
  assert not exists (
    select 1 from public.departments where hospital_id in (hospital_a, hospital_b)
  ), 'Test departments must be rolled back.';
  assert not exists (
    select 1 from sebapath_private.department_audit_log
    where hospital_id in (hospital_a, hospital_b)
  ), 'Test audit records must be rolled back.';
  assert not exists (
    select 1 from public.hospital_admins where user_id = admin_id
  ), 'Test hospital memberships must be rolled back.';
  assert not exists (
    select 1 from sebapath_private.super_admins where user_id = super_id
  ), 'Test Super Admin membership must be rolled back.';

  raise notice 'PASS: department saves, permissions, revisions, audit records and cleanup';
end;
$test$;
