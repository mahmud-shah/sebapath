do $test$
declare
  actor_id uuid := gen_random_uuid();
  target_id uuid := gen_random_uuid();
  ordinary_id uuid := gen_random_uuid();
  hospital_id_a uuid := gen_random_uuid();
  hospital_id_b uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  result jsonb;
  expected jsonb;
  denied boolean;
  assurance text;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert has_function_privilege(
    'authenticated',
    'public.get_hospital_admin_membership(uuid,uuid)',
    'EXECUTE'
  ), 'Authenticated callers must be able to reach the authorization check.';

  assert not has_function_privilege(
    'anon',
    'public.get_hospital_admin_membership(uuid,uuid)',
    'EXECUTE'
  ), 'Anonymous callers must not execute the lookup.';

  assert not has_function_privilege(
    'service_role',
    'public.get_hospital_admin_membership(uuid,uuid)',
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
    values
      (
        hospital_id_a,
        'membership-test-' || hospital_id_a::text,
        'সদস্যপদ পরীক্ষার হাসপাতাল',
        'Membership test hospital',
        false,
        true
      ),
      (
        hospital_id_b,
        'membership-test-' || hospital_id_b::text,
        'দ্বিতীয় পরীক্ষার হাসপাতাল',
        'Second membership test hospital',
        false,
        true
      );

    insert into sebapath_private.super_admins (
      user_id,
      is_active,
      revision
    )
    values (actor_id, true, 0);

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values
      (hospital_id_a, target_id, true, 7),
      (hospital_id_a, ordinary_id, true, 0);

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
      perform public.get_hospital_admin_membership(hospital_id_a, target_id);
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
      perform public.get_hospital_admin_membership(hospital_id_a, target_id);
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

    result := public.get_hospital_admin_membership(hospital_id_a, target_id);

    expected := jsonb_build_object(
      'hospital_id', hospital_id_a,
      'user_id', target_id,
      'membership', jsonb_build_object(
        'is_active', true,
        'revision', 7
      )
    );

    assert result = expected, 'The active membership response is incorrect.';

    result := public.get_hospital_admin_membership(hospital_id_b, target_id);

    expected := jsonb_build_object(
      'hospital_id', hospital_id_b,
      'user_id', target_id,
      'membership', null
    );

    assert result = expected, 'Memberships must be scoped to the requested hospital.';

    result := public.get_hospital_admin_membership(hospital_id_a, actor_id);

    expected := jsonb_build_object(
      'hospital_id', hospital_id_a,
      'user_id', actor_id,
      'membership', null
    );

    assert result = expected, 'A missing membership must return explicit null.';

    denied := false;

    begin
      perform public.get_hospital_admin_membership(null, target_id);
    exception
      when sqlstate '22023' then
        denied := true;
        assert sqlerrm = 'INVALID_MEMBERSHIP_QUERY', 'Expected invalid hospital input.';
    end;

    assert denied, 'A null hospital ID must be rejected.';

    denied := false;

    begin
      perform public.get_hospital_admin_membership(hospital_id_a, null);
    exception
      when sqlstate '22023' then
        denied := true;
        assert sqlerrm = 'INVALID_MEMBERSHIP_QUERY', 'Expected invalid user input.';
    end;

    assert denied, 'A null user ID must be rejected.';

    denied := false;

    begin
      perform public.get_hospital_admin_membership(missing_hospital_id, target_id);
    exception
      when sqlstate '22023' then
        denied := true;
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'Expected a missing hospital rejection.';
    end;

    assert denied, 'A nonexistent hospital must not look like an unassigned membership.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = 8
    where hospital_id = hospital_id_a
      and user_id = target_id;

    execute 'set local role authenticated';

    result := public.get_hospital_admin_membership(hospital_id_a, target_id);

    expected := jsonb_build_object(
      'hospital_id', hospital_id_a,
      'user_id', target_id,
      'membership', jsonb_build_object(
        'is_active', false,
        'revision', 8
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
      perform public.get_hospital_admin_membership(hospital_id_a, target_id);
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
      perform public.get_hospital_admin_membership(hospital_id_a, target_id);
    exception
      when sqlstate '42501' then
        denied := true;
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Expected revoked access to be rejected.';
    end;

    assert denied, 'Revoked super-admin membership must not permit a lookup.';

    execute 'reset role';

    -- Roll back every fixture without requiring a separate cleanup query.
    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_MEMBERSHIP_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_MEMBERSHIP_TEST_FIXTURES' then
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
    where hospital_id in (hospital_id_a, hospital_id_b)
  ), 'Test hospitals were not rolled back.';

  assert not exists (
    select 1
    from sebapath_private.super_admins
    where user_id = actor_id
  ), 'The test super-admin membership was not rolled back.';

  raise notice 'PASS: hospital administrator membership lookup checks';
end;
$test$;