do $test$
declare
  test_user_id uuid := gen_random_uuid();
  test_hospital_id uuid;
  access_result jsonb;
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
    'public.get_staff_access()',
    'execute'
  ), 'Anonymous users must not execute the staff access function.';

  assert not has_function_privilege(
    'service_role',
    'public.get_staff_access()',
    'execute'
  ), 'The service role must not execute the staff access function.';

  assert has_function_privilege(
    'authenticated',
    'public.get_staff_access()',
    'execute'
  ), 'Authenticated users must be able to request their own access.';

  select hospital_id
  into test_hospital_id
  from public.hospitals
  order by hospital_id
  limit 1;

  assert test_hospital_id is not null,
    'This test requires at least one existing hospital.';

  begin
    insert into auth.users (
      id,
      email,
      email_confirmed_at,
      is_anonymous
    )
    values (
      test_user_id,
      'staff-access-' || test_user_id::text || '@example.invalid',
      now(),
      false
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
        'aal', 'aal1'
      )::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_access();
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

    access_result := public.get_staff_access();

    assert access_result ->> 'user_id' = test_user_id::text,
      'The response must identify only the caller.';

    assert access_result ->> 'role' = 'none',
      'MFA alone must not grant an administrator role.';

    assert access_result -> 'hospital_ids' = '[]'::jsonb,
      'An unassigned account must have no hospital assignments.';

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

    execute 'set local role authenticated';

    access_result := public.get_staff_access();

    assert access_result ->> 'role' = 'hospital-admin',
      'An active hospital administrator must be recognized.';

    assert access_result -> 'hospital_ids' =
      jsonb_build_array(test_hospital_id),
      'The response must contain exactly the assigned hospital.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where user_id = test_user_id
      and hospital_id = test_hospital_id;

    execute 'set local role authenticated';

    access_result := public.get_staff_access();

    assert access_result ->> 'role' = 'none',
      'Revoked hospital membership must not grant access.';

    assert access_result -> 'hospital_ids' = '[]'::jsonb,
      'Revoked hospital assignments must not be returned.';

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

    access_result := public.get_staff_access();

    assert access_result ->> 'role' = 'super-admin',
      'An active Super Admin must be recognized.';

    assert access_result -> 'hospital_ids' = '[]'::jsonb,
      'Super Admin scope must not depend on individual assignments.';

    execute 'reset role';

    update sebapath_private.super_admins
    set is_active = false
    where user_id = test_user_id;

    execute 'set local role authenticated';

    assert public.get_staff_access() ->> 'role' = 'none',
      'Revoked Super Admin membership must not grant access.';

    execute 'reset role';

    update auth.users
    set banned_until = now() + interval '1 hour'
    where id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_access();
      raise exception 'FAIL: a banned account was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE',
          'Expected the account eligibility check.';
    end;

    execute 'reset role';

    completed := true;

    -- Roll back all fixtures after successful assertions.
    raise exception using
      errcode = 'ZX001',
      message = 'STAFF_ACCESS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'STAFF_ACCESS_TEST_ROLLBACK'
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
    from public.hospital_admins
    where user_id = test_user_id
  ), 'The test hospital membership must have been rolled back.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id = test_user_id
  ), 'The test Super Admin membership must have been rolled back.';

  raise notice
    'PASS: staff access identity, MFA, membership, revocation and cleanup checks';
end;
$test$;