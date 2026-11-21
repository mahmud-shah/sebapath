do $test$
declare
  actor_id uuid := gen_random_uuid();
  target_id uuid := gen_random_uuid();
  ordinary_id uuid := gen_random_uuid();
  test_hospital_id uuid := gen_random_uuid();
  missing_id uuid := gen_random_uuid();
  result jsonb;
  expected jsonb;
  denied boolean;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert has_function_privilege(
    'authenticated',
    'public.get_super_admin_membership(uuid)',
    'EXECUTE'
  ), 'Authenticated callers must be able to reach the authorization check.';

  assert not has_function_privilege(
    'anon',
    'public.get_super_admin_membership(uuid)',
    'EXECUTE'
  ), 'Anonymous callers must not execute the lookup.';

  assert not has_function_privilege(
    'service_role',
    'public.get_super_admin_membership(uuid)',
    'EXECUTE'
  ), 'The lookup must not require service-role execution.';

  begin
    insert into auth.users (
      id,
      email,
      email_confirmed_at,
      is_anonymous
    )
    values
      (
        actor_id,
        actor_id::text || '@example.invalid',
        now() - interval '1 minute',
        false
      ),
      (
        target_id,
        target_id::text || '@example.invalid',
        now() - interval '1 minute',
        false
      ),
      (
        ordinary_id,
        ordinary_id::text || '@example.invalid',
        now() - interval '1 minute',
        false
      );

    insert into public.hospitals (
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_active,
      is_demo
    )
    values (
      test_hospital_id,
      'super-admin-membership-test-' || test_hospital_id::text,
      'সুপার অ্যাডমিন পরীক্ষার হাসপাতাল',
      'Super admin membership test hospital',
      false,
      true
    );

    insert into sebapath_private.super_admins (
      user_id,
      is_active,
      revision
    )
    values
      (actor_id, true, 0),
      (target_id, true, 4);

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values (test_hospital_id, ordinary_id, true, 0);

    perform set_config('request.jwt.claim.sub', actor_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', actor_id,
        'aal', 'aal1'
      )::text,
      true
    );

    execute 'set local role authenticated';

    denied := false;

    begin
      perform public.get_super_admin_membership(target_id);
    exception
      when sqlstate '42501' then
        denied := true;
        assert sqlerrm = 'MFA_REQUIRED', 'Expected an MFA rejection.';
    end;

    assert denied, 'A super admin without MFA must be rejected.';

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', ordinary_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', ordinary_id,
        'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    denied := false;

    begin
      perform public.get_super_admin_membership(target_id);
    exception
      when sqlstate '42501' then
        denied := true;
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Expected a role rejection.';
    end;

    assert denied, 'A hospital admin must not use the super-admin lookup.';

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', actor_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'role', 'authenticated',
        'sub', actor_id,
        'aal', 'aal2'
      )::text,
      true
    );

    execute 'set local role authenticated';

    result := public.get_super_admin_membership(target_id);

    expected := jsonb_build_object(
      'user_id', target_id,
      'membership', jsonb_build_object(
        'is_active', true,
        'revision', 4
      )
    );

    assert result = expected, 'The active membership response is incorrect.';

    result := public.get_super_admin_membership(actor_id);

    expected := jsonb_build_object(
      'user_id', actor_id,
      'membership', jsonb_build_object(
        'is_active', true,
        'revision', 0
      )
    );

    assert result = expected, 'A super admin must be able to look up their own membership.';

    result := public.get_super_admin_membership(ordinary_id);

    expected := jsonb_build_object(
      'user_id', ordinary_id,
      'membership', null
    );

    assert result = expected, 'A hospital admin must not appear as a super admin.';

    result := public.get_super_admin_membership(missing_id);

    expected := jsonb_build_object(
      'user_id', missing_id,
      'membership', null
    );

    assert result = expected, 'A missing membership must return explicit null.';

    denied := false;

    begin
      perform public.get_super_admin_membership(null);
    exception
      when sqlstate '22023' then
        denied := true;
        assert sqlerrm = 'INVALID_MEMBERSHIP_QUERY', 'Expected invalid user input.';
    end;

    assert denied, 'A null user ID must be rejected.';

    execute 'reset role';

    update sebapath_private.super_admins
    set is_active = false, revision = 5
    where user_id = target_id;

    execute 'set local role authenticated';

    result := public.get_super_admin_membership(target_id);

    expected := jsonb_build_object(
      'user_id', target_id,
      'membership', jsonb_build_object(
        'is_active', false,
        'revision', 5
      )
    );

    assert result = expected, 'Inactive memberships must retain their revision.';

    execute 'reset role';

    update auth.users
    set banned_until = now() + interval '1 hour'
    where id = actor_id;

    execute 'set local role authenticated';

    denied := false;

    begin
      perform public.get_super_admin_membership(target_id);
    exception
      when sqlstate '42501' then
        denied := true;
        assert sqlerrm = 'STAFF_ACCOUNT_UNAVAILABLE', 'Expected an account rejection.';
    end;

    assert denied, 'A banned super-admin account must be rejected.';

    execute 'reset role';

    update auth.users
    set banned_until = null
    where id = actor_id;

    update sebapath_private.super_admins
    set is_active = false, revision = 1
    where user_id = actor_id;

    execute 'set local role authenticated';

    denied := false;

    begin
      perform public.get_super_admin_membership(target_id);
    exception
      when sqlstate '42501' then
        denied := true;
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Expected revoked access to be rejected.';
    end;

    assert denied, 'Revoked super-admin membership must not permit a lookup.';

    execute 'reset role';

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_SUPER_ADMIN_MEMBERSHIP_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_SUPER_ADMIN_MEMBERSHIP_TEST_FIXTURES' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The test role must be restored.';

  assert not exists (
    select 1
    from auth.users
    where id in (actor_id, target_id, ordinary_id)
  ), 'Test users were not rolled back.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = test_hospital_id
  ), 'The test hospital was not rolled back.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id in (actor_id, target_id)
  ), 'Test super-admin memberships were not rolled back.';

  raise notice 'PASS: super administrator membership lookup checks';
end;
$test$;
