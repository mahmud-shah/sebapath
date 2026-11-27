do $test$
declare
  actor_id uuid := gen_random_uuid();
  admin_a_id uuid := gen_random_uuid();
  admin_b_id uuid := gen_random_uuid();
  admin_other_id uuid := gen_random_uuid();
  anonymous_id uuid := gen_random_uuid();
  deleted_id uuid := gen_random_uuid();
  twin_a_id uuid := gen_random_uuid();
  twin_b_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  empty_hospital_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  suffix text := replace(gen_random_uuid()::text, '-', '');
  result jsonb;
  denied boolean;
  invalid_email text;
  list_signature text := 'public.get_hospital_admins(uuid)';
  find_signature text := 'public.find_staff_user_by_email(text)';
  role_name text;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert has_function_privilege('authenticated', list_signature, 'EXECUTE')
    and has_function_privilege('authenticated', find_signature, 'EXECUTE'),
    'Authenticated callers must reach the authorization checks.';

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(role_name, list_signature, 'EXECUTE')
      and not has_function_privilege(role_name, find_signature, 'EXECUTE'),
      format('%s must not call the admin directory functions.', role_name);
  end loop;

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous, deleted_at)
    values
      (actor_id, 'directory-actor-' || suffix || '@example.invalid', now(), false, null),
      (admin_a_id, 'B-Admin-' || suffix || '@Example.invalid', now(), false, null),
      (admin_b_id, 'a-admin-' || suffix || '@example.invalid', now(), false, null),
      (admin_other_id, 'other-admin-' || suffix || '@example.invalid', now(), false, null),
      (anonymous_id, 'anonymous-' || suffix || '@example.invalid', null, true, null),
      (deleted_id, 'deleted-' || suffix || '@example.invalid', now(), false, now()),
      (twin_a_id, 'twin-' || suffix || '@example.invalid', now(), false, null),
      (twin_b_id, 'TWIN-' || suffix || '@example.invalid', now(), false, null);

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'directory-a-' || suffix, 'হাসপাতাল ক', 'Directory A', true, false),
      (hospital_b_id, 'directory-b-' || suffix, 'হাসপাতাল খ', 'Directory B', true, false),
      (empty_hospital_id, 'directory-empty-' || suffix, 'হাসপাতাল গ', 'Directory C', true, false);

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (actor_id, true, 0);

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values
      (hospital_a_id, admin_a_id, true, 2),
      (hospital_a_id, admin_b_id, false, 5),
      (hospital_b_id, admin_other_id, true, 0);

    perform set_config('request.jwt.claim.sub', actor_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', actor_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_hospital_admins(hospital_a_id);
      raise exception 'FAIL: an aal1 listing was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Listing must require MFA.';
    end;

    begin
      perform public.find_staff_user_by_email('b-admin-' || suffix || '@example.invalid');
      raise exception 'FAIL: an aal1 email lookup was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Email lookup must require MFA.';
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', admin_a_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', admin_a_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_hospital_admins(hospital_a_id);
      raise exception 'FAIL: a hospital admin listed admins.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may list admins.';
    end;

    begin
      perform public.find_staff_user_by_email('not an email');
      raise exception 'FAIL: a hospital admin looked up an email.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED',
          'The role check must come before email validation.';
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', actor_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', actor_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    result := public.get_hospital_admins(hospital_a_id);

    assert result = jsonb_build_object(
      'user_id', actor_id,
      'hospital_id', hospital_a_id,
      'admins', jsonb_build_array(
        jsonb_build_object(
          'user_id', admin_b_id,
          'email', 'a-admin-' || suffix || '@example.invalid',
          'is_active', false,
          'revision', 5
        ),
        jsonb_build_object(
          'user_id', admin_a_id,
          'email', 'B-Admin-' || suffix || '@Example.invalid',
          'is_active', true,
          'revision', 2
        )
      )
    ), 'The listing must hold this hospital''s admins only, ordered by email.';

    result := public.get_hospital_admins(empty_hospital_id);

    assert result -> 'admins' = '[]'::jsonb,
      'A hospital without admins must return an empty list.';

    begin
      perform public.get_hospital_admins(null);
      raise exception 'FAIL: a null hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID', 'A null hospital must be rejected.';
    end;

    begin
      perform public.get_hospital_admins(missing_hospital_id);
      raise exception 'FAIL: a missing hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    result := public.find_staff_user_by_email('  B-ADMIN-' || upper(suffix) || '@Example.Invalid ');

    assert result = jsonb_build_object(
      'email', 'b-admin-' || suffix || '@example.invalid',
      'user_id', admin_a_id
    ), 'Email lookup must ignore case and surrounding spaces.';

    result := public.find_staff_user_by_email('b-admin-' || suffix || '@example.invalid');

    assert result ->> 'user_id' = admin_a_id::text,
      'Stored mixed-case emails must still be found.';

    result := public.find_staff_user_by_email('nobody-' || suffix || '@example.invalid');

    assert result = jsonb_build_object(
      'email', 'nobody-' || suffix || '@example.invalid',
      'user_id', null
    ), 'An unknown email must return an explicit null user.';

    result := public.find_staff_user_by_email('anonymous-' || suffix || '@example.invalid');

    assert result -> 'user_id' = 'null'::jsonb,
      'Anonymous accounts must not be found by email.';

    result := public.find_staff_user_by_email('deleted-' || suffix || '@example.invalid');

    assert result -> 'user_id' = 'null'::jsonb,
      'Deleted accounts must not be found by email.';

    begin
      perform public.find_staff_user_by_email('twin-' || suffix || '@example.invalid');
      raise exception 'FAIL: an ambiguous email picked an account.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_EMAIL_AMBIGUOUS',
          'An email shared by several accounts must be refused.';
    end;

    foreach invalid_email in array array[
      '',
      '   ',
      'no-at-sign',
      '@example.invalid',
      'user@',
      'a@b@example.invalid',
      'two words@example.invalid',
      'tab' || chr(9) || '@example.invalid',
      repeat('x', 305) || '@example.invalid'
    ] loop
      begin
        perform public.find_staff_user_by_email(invalid_email);
        raise exception 'FAIL: invalid email % was accepted.', invalid_email;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_EMAIL',
            format('Invalid email %L must be rejected.', invalid_email);
      end;
    end loop;

    begin
      perform public.find_staff_user_by_email(null);
      raise exception 'FAIL: a null email was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_EMAIL', 'A null email must be rejected.';
    end;

    result := public.find_staff_user_by_email(repeat('x', 304) || '@example.invalid');

    assert result -> 'user_id' = 'null'::jsonb,
      'An email of exactly 320 characters must be accepted.';

    execute 'reset role';

    update sebapath_private.super_admins
    set is_active = false, revision = 1
    where user_id = actor_id;

    execute 'set local role authenticated';

    denied := false;

    begin
      perform public.get_hospital_admins(hospital_a_id);
    exception
      when insufficient_privilege then
        denied := sqlerrm = 'SUPER_ADMIN_REQUIRED';
    end;

    assert denied, 'A revoked super admin must not list admins.';

    denied := false;

    begin
      perform public.find_staff_user_by_email('b-admin-' || suffix || '@example.invalid');
    exception
      when insufficient_privilege then
        denied := sqlerrm = 'SUPER_ADMIN_REQUIRED';
    end;

    assert denied, 'A revoked super admin must not look up emails.';

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_ADMIN_DIRECTORY_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_ADMIN_DIRECTORY_TEST_FIXTURES' then
        raise;
      end if;
  end;

  assert completed, 'The admin directory test did not reach its end.';
  assert current_user = 'postgres', 'The test role must be restored.';

  assert not exists (
    select 1 from auth.users
    where id in (
      actor_id, admin_a_id, admin_b_id, admin_other_id,
      anonymous_id, deleted_id, twin_a_id, twin_b_id
    )
  ), 'Test users were not rolled back.';

  assert not exists (
    select 1 from public.hospitals
    where hospital_id in (hospital_a_id, hospital_b_id, empty_hospital_id)
  ), 'Test hospitals were not rolled back.';

  raise notice 'PASS: hospital admin directory checks';
end;
$test$;
