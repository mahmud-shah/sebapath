do $test$
declare
  super_admin_id uuid := gen_random_uuid();
  other_super_admin_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  invited_id uuid := gen_random_uuid();
  stranger_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  invite_email text := 'invited-' || gen_random_uuid()::text || '@example.invalid';
  token_a bytea := sha256(convert_to('token-a-' || gen_random_uuid()::text, 'UTF8'));
  token_b bytea := sha256(convert_to('token-b-' || gen_random_uuid()::text, 'UTF8'));
  token_c bytea := sha256(convert_to('token-c-' || gen_random_uuid()::text, 'UTF8'));
  result jsonb;
  first_invite_id uuid;
  second_invite_id uuid;
  saved record;
  role_name text;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    assert not has_table_privilege(role_name, 'sebapath_private.staff_invites', 'SELECT')
      and not has_table_privilege(role_name, 'sebapath_private.staff_invites', 'INSERT')
      and not has_table_privilege(role_name, 'sebapath_private.staff_invites', 'UPDATE')
      and not has_table_privilege(role_name, 'sebapath_private.staff_invites', 'DELETE'),
      format('%s must not access invites directly.', role_name);
  end loop;

  foreach role_name in array array[
    'public.create_staff_invite(text,uuid,bytea)',
    'public.get_staff_invites(uuid)',
    'public.revoke_staff_invite(uuid,uuid)'
  ] loop
    assert has_function_privilege('authenticated', role_name, 'EXECUTE')
      and not has_function_privilege('anon', role_name, 'EXECUTE')
      and not has_function_privilege('service_role', role_name, 'EXECUTE'),
      format('%s must be available to signed-in staff only.', role_name);
  end loop;

  foreach role_name in array array[
    'public.get_staff_invite_by_token(bytea)',
    'public.complete_staff_invite(bytea,uuid)'
  ] loop
    assert has_function_privilege('service_role', role_name, 'EXECUTE')
      and not has_function_privilege('anon', role_name, 'EXECUTE')
      and not has_function_privilege('authenticated', role_name, 'EXECUTE'),
      format('%s must be available to the server only.', role_name);
  end loop;

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values
      (super_admin_id, 'invite-super-' || super_admin_id::text || '@example.invalid', now(), false),
      (other_super_admin_id, 'invite-super-' || other_super_admin_id::text || '@example.invalid', now(), false),
      (admin_id, 'invite-admin-' || admin_id::text || '@example.invalid', now(), false);

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (super_admin_id, true, 0), (other_super_admin_id, true, 0);

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'invites-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Invites A', true, true),
      (hospital_b_id, 'invites-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Invites B', true, true);

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, admin_id, true, 0);

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal1')::text,
      true
    );
    execute 'set local role authenticated';

    begin
      perform public.create_staff_invite(invite_email, hospital_a_id, token_a);
      raise exception 'FAIL: an aal1 invite was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Creating an invite must require MFA.';
    end;

    execute 'reset role';
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    begin
      perform public.create_staff_invite(invite_email, hospital_a_id, token_a);
      raise exception 'FAIL: a hospital admin created an invite.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may invite.';
    end;

    begin
      perform public.get_staff_invites(hospital_a_id);
      raise exception 'FAIL: a hospital admin listed invites.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may list invites.';
    end;

    execute 'reset role';
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    for saved in
      select * from (values
        ('an empty email', '', hospital_a_id, token_a, 'INVALID_EMAIL'),
        ('an email without @', 'staff.example.invalid', hospital_a_id, token_a, 'INVALID_EMAIL'),
        ('an email with spaces', 'staff member@example.invalid', hospital_a_id, token_a, 'INVALID_EMAIL'),
        ('a short token hash', invite_email, hospital_a_id, '\x0102'::bytea, 'INVALID_STAFF_INVITE'),
        ('a missing token hash', invite_email, hospital_a_id, null::bytea, 'INVALID_STAFF_INVITE'),
        ('a missing hospital', invite_email, null::uuid, token_a, 'INVALID_STAFF_INVITE'),
        ('an unknown hospital', invite_email, gen_random_uuid(), token_a, 'HOSPITAL_NOT_FOUND'),
        ('an existing account', upper('invite-admin-' || admin_id::text || '@example.invalid'), hospital_a_id, token_a, 'STAFF_ACCOUNT_EXISTS')
      ) as cases (name, email, hospital, token, expected)
    loop
      begin
        perform public.create_staff_invite(saved.email, saved.hospital, saved.token);
        raise exception 'FAIL: % was accepted.', saved.name;
      exception
        when invalid_parameter_value then
          assert sqlerrm = saved.expected,
            format('%s must be rejected with %s, got %s.', saved.name, saved.expected, sqlerrm);
      end;
    end loop;

    result := public.create_staff_invite('  ' || upper(invite_email) || ' ', hospital_a_id, token_a);
    first_invite_id := (result ->> 'invite_id')::uuid;

    assert result ->> 'user_id' = super_admin_id::text
      and result ->> 'email' = invite_email
      and result ->> 'hospital_id' = hospital_a_id::text,
      'An invite must return the normalized email and hospital.';

    assert (result ->> 'expires_at')::timestamptz - clock_timestamp()
      between interval '47 hours 59 minutes' and interval '48 hours',
      'An invite must expire after 48 hours.';

    result := public.create_staff_invite(invite_email, hospital_b_id, token_b);
    second_invite_id := (result ->> 'invite_id')::uuid;

    result := public.get_staff_invites(hospital_a_id);

    assert result -> 'invites' = '[]'::jsonb,
      'A new invite for the same email must replace the earlier one.';

    result := public.get_staff_invites(hospital_b_id);

    assert jsonb_array_length(result -> 'invites') = 1
      and result -> 'invites' -> 0 ->> 'invite_id' = second_invite_id::text
      and result -> 'invites' -> 0 ->> 'email' = invite_email
      and (result -> 'invites' -> 0 ->> 'expired')::boolean = false
      and result ->> 'hospital_id' = hospital_b_id::text,
      'Pending invites must be listed per hospital.';

    begin
      perform public.create_staff_invite('other-' || invite_email, hospital_a_id, token_b);
      raise exception 'FAIL: a reused token hash was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'STAFF_INVITE_CONFLICT', 'A reused token hash must conflict.';
    end;

    begin
      perform public.revoke_staff_invite(hospital_a_id, second_invite_id);
      raise exception 'FAIL: an invite was revoked through another hospital.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_NOT_FOUND', 'Revoking must match the hospital.';
    end;

    execute 'reset role';

    select status, revoked_by into saved
    from sebapath_private.staff_invites
    where invite_id = first_invite_id;

    assert saved.status = 'revoked' and saved.revoked_by = super_admin_id,
      'The replaced invite must be revoked by the super admin.';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'service_role')::text,
      true
    );
    execute 'set local role service_role';

    result := public.get_staff_invite_by_token(token_b);

    assert result ->> 'email' = invite_email
      and result ->> 'hospital_id' = hospital_b_id::text
      and result ->> 'hospital_name_bn' = 'হাসপাতাল খ'
      and result ->> 'hospital_name_en' = 'Invites B',
      'The server must read a pending invite by its token.';

    begin
      perform public.get_staff_invite_by_token(token_a);
      raise exception 'FAIL: a replaced invite was readable.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_UNAVAILABLE', 'A replaced invite must be unavailable.';
    end;

    begin
      perform public.get_staff_invite_by_token(token_c);
      raise exception 'FAIL: an unknown token was readable.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_UNAVAILABLE', 'An unknown token must be unavailable.';
    end;

    execute 'reset role';

    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values
      (invited_id, invite_email, now(), false),
      (stranger_id, 'stranger-' || stranger_id::text || '@example.invalid', now(), false);

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'service_role')::text,
      true
    );
    execute 'set local role service_role';

    begin
      perform public.complete_staff_invite(token_b, stranger_id);
      raise exception 'FAIL: an invite was completed for another account.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_USER_MISMATCH', 'The account must match the invited email.';
    end;

    assert public.complete_staff_invite(token_b, invited_id) = hospital_b_id,
      'Completing an invite must return its hospital.';

    begin
      perform public.complete_staff_invite(token_b, invited_id);
      raise exception 'FAIL: an invite was completed twice.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_UNAVAILABLE', 'An invite must be single use.';
    end;

    execute 'reset role';

    assert exists (
      select 1 from public.hospital_admins
      where hospital_id = hospital_b_id
        and user_id = invited_id
        and is_active
        and revision = 0
    ), 'The invited account must become an admin of the invited hospital.';

    assert not exists (
      select 1 from public.hospital_admins
      where hospital_id = hospital_a_id and user_id = invited_id
    ), 'The invited account must not reach other hospitals.';

    assert exists (
      select 1 from sebapath_private.hospital_admin_audit_log
      where actor_user_id = super_admin_id
        and target_user_id = invited_id
        and hospital_id = hospital_b_id
        and previous_active is null
        and next_active
        and next_revision = 0
    ), 'The assignment must be audited as the inviting super admin.';

    select status, accepted_user_id into saved
    from sebapath_private.staff_invites
    where invite_id = second_invite_id;

    assert saved.status = 'accepted' and saved.accepted_user_id = invited_id,
      'The invite must be marked accepted.';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', other_super_admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    result := public.create_staff_invite('late-' || invite_email, hospital_a_id, token_c);
    first_invite_id := (result ->> 'invite_id')::uuid;

    execute 'reset role';

    update sebapath_private.staff_invites
    set created_at = clock_timestamp() - interval '3 days',
        expires_at = clock_timestamp() - interval '1 second'
    where invite_id = first_invite_id;

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    result := public.get_staff_invites(hospital_a_id);

    assert jsonb_array_length(result -> 'invites') = 1
      and (result -> 'invites' -> 0 ->> 'expired')::boolean,
      'An expired invite must be listed as expired until it is revoked.';

    execute 'reset role';
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'service_role')::text,
      true
    );
    execute 'set local role service_role';

    begin
      perform public.get_staff_invite_by_token(token_c);
      raise exception 'FAIL: an expired invite was readable.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_UNAVAILABLE', 'An expired invite must be unavailable.';
    end;

    execute 'reset role';

    update sebapath_private.staff_invites
    set expires_at = clock_timestamp() + interval '1 hour'
    where invite_id = first_invite_id;

    update sebapath_private.super_admins
    set is_active = false
    where user_id = other_super_admin_id;

    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values (gen_random_uuid(), 'late-' || invite_email, now(), false)
    returning id into stranger_id;

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'service_role')::text,
      true
    );
    execute 'set local role service_role';

    begin
      perform public.complete_staff_invite(token_c, stranger_id);
      raise exception 'FAIL: an invite outlived its super admin.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_UNAVAILABLE',
          'An invite must lapse when its creator is no longer a super admin.';
    end;

    execute 'reset role';
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    perform public.revoke_staff_invite(hospital_a_id, first_invite_id);

    begin
      perform public.revoke_staff_invite(hospital_a_id, first_invite_id);
      raise exception 'FAIL: an invite was revoked twice.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'STAFF_INVITE_NOT_FOUND', 'A revoked invite must not be revoked again.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_STAFF_INVITE_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_STAFF_INVITE_TEST_FIXTURES' then
        raise;
      end if;
  end;

  execute 'reset role';

  assert completed, 'The staff invite test did not reach its end.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'Test hospitals were not rolled back.';

  raise notice 'PASS: staff invite checks';
end;
$test$;
