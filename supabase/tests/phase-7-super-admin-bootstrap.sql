begin;

set local plpgsql.check_asserts = on;

do $$
begin
  assert current_user = 'postgres',
    'Run this test as postgres.';

  assert exists (
    select 1
    from sebapath_private.super_admin_bootstrap
    where singleton = true
      and target_user_id is null
  ), 'Run this test before the real bootstrap.';

  assert not exists (
    select 1 from sebapath_private.super_admins
  ), 'The Super Admin registry must be empty.';

  assert not exists (
    select 1 from sebapath_private.super_admin_audit_log
  ), 'Existing role history requires review before this test.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000741',
      '99000000-0000-4000-8000-000000000742'
    )
  ), 'A bootstrap-test user ID is already in use.';
end;
$$;

insert into auth.users (
  id,
  email,
  email_confirmed_at,
  is_anonymous
)
values (
  '99000000-0000-4000-8000-000000000741',
  'sebapath-bootstrap-test@example.invalid',
  now(),
  false
);

do $$
declare
  checked_role text;
begin
  foreach checked_role in array
    array['anon', 'authenticated', 'service_role']
  loop
    assert not has_function_privilege(
      checked_role,
      'sebapath_private.bootstrap_super_admin(uuid)',
      'EXECUTE'
    ), format('%s can execute bootstrap.', checked_role);

    assert not has_table_privilege(
      checked_role,
      'sebapath_private.super_admin_bootstrap',
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'
    ), format('%s has direct bootstrap-state access.', checked_role);
  end loop;

  assert (
    select prosecdef = false
    from pg_proc
    where oid =
      'sebapath_private.bootstrap_super_admin(uuid)'::regprocedure
  ), 'Bootstrap must not elevate caller privileges.';
end;
$$;

set local role authenticated;

do $$
begin
  begin
    perform sebapath_private.bootstrap_super_admin(
      '99000000-0000-4000-8000-000000000741'
    );

    raise exception 'An application caller unexpectedly executed bootstrap.';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;

reset role;

do $$
begin
  begin
    perform sebapath_private.bootstrap_super_admin(null);
    raise exception 'A null target unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'INVALID_BOOTSTRAP_USER';
  end;

  begin
    perform sebapath_private.bootstrap_super_admin(
      '99000000-0000-4000-8000-000000000742'
    );
    raise exception 'A nonexistent account unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end;
end;
$$;

do $$
declare
  test_user constant uuid :=
    '99000000-0000-4000-8000-000000000741';
begin
  update auth.users
  set email_confirmed_at = null
  where id = test_user;

  begin
    perform sebapath_private.bootstrap_super_admin(test_user);
    raise exception 'An unconfirmed account unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end;

  update auth.users
  set email_confirmed_at = now(), is_anonymous = true
  where id = test_user;

  begin
    perform sebapath_private.bootstrap_super_admin(test_user);
    raise exception 'An anonymous account unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end;

  update auth.users
  set
    is_anonymous = false,
    banned_until = now() + interval '1 day'
  where id = test_user;

  begin
    perform sebapath_private.bootstrap_super_admin(test_user);
    raise exception 'A banned account unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end;

  update auth.users
  set banned_until = null, deleted_at = now()
  where id = test_user;

  begin
    perform sebapath_private.bootstrap_super_admin(test_user);
    raise exception 'A deleted account unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end;

  update auth.users
  set deleted_at = null, email = ''
  where id = test_user;

  begin
    perform sebapath_private.bootstrap_super_admin(test_user);
    raise exception 'An account without email unexpectedly succeeded.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'BOOTSTRAP_USER_NOT_ELIGIBLE';
  end;

  update auth.users
  set email = 'sebapath-bootstrap-test@example.invalid'
  where id = test_user;
end;
$$;

insert into sebapath_private.super_admins (user_id, is_active)
values ('99000000-0000-4000-8000-000000000741', false);

do $$
begin
  begin
    perform sebapath_private.bootstrap_super_admin(
      '99000000-0000-4000-8000-000000000741'
    );
    raise exception 'An existing inactive membership did not block bootstrap.';
  exception
    when raise_exception then
      assert sqlerrm = 'SUPER_ADMIN_REGISTRY_NOT_EMPTY';
  end;
end;
$$;

delete from sebapath_private.super_admins
where user_id = '99000000-0000-4000-8000-000000000741';

-- A rolled-back bootstrap must leave neither membership nor completion state.
do $$
begin
  begin
    perform sebapath_private.bootstrap_super_admin(
      '99000000-0000-4000-8000-000000000741'
    );

    raise exception 'BOOTSTRAP_ROLLBACK_PROBE';
  exception
    when raise_exception then
      assert sqlerrm = 'BOOTSTRAP_ROLLBACK_PROBE';
  end;

  assert not exists (
    select 1 from sebapath_private.super_admins
  ), 'The rolled-back bootstrap left a membership.';

  assert exists (
    select 1
    from sebapath_private.super_admin_bootstrap
    where singleton = true
      and target_user_id is null
      and completed_at is null
  ), 'The rolled-back bootstrap left completion state.';
end;
$$;

do $$
begin
  assert sebapath_private.bootstrap_super_admin(
    '99000000-0000-4000-8000-000000000741'
  ) = '99000000-0000-4000-8000-000000000741'::uuid,
    'An eligible account was not bootstrapped.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000741'
      and is_active = true
      and revision = 0
  ), 'The initial membership is incorrect.';

  assert exists (
    select 1
    from sebapath_private.super_admin_bootstrap
    where singleton = true
      and target_user_id = '99000000-0000-4000-8000-000000000741'
      and completed_at is not null
      and executed_by = current_user
      and session_identity = session_user
  ), 'The bootstrap audit record is incorrect.';

  begin
    perform sebapath_private.bootstrap_super_admin(
      '99000000-0000-4000-8000-000000000741'
    );
    raise exception 'Repeated bootstrap unexpectedly succeeded.';
  exception
    when raise_exception then
      assert sqlerrm = 'BOOTSTRAP_ALREADY_COMPLETED';
  end;
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000741';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000741","role":"authenticated","aal":"aal1"}';

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'Bootstrap must not bypass MFA.';
end;
$$;

set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000741","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_super_admin() is true,
    'The bootstrapped account should be recognized with AAL2.';
end;
$$;

reset role;

delete from sebapath_private.super_admins
where user_id = '99000000-0000-4000-8000-000000000741';

do $$
begin
  begin
    perform sebapath_private.bootstrap_super_admin(
      '99000000-0000-4000-8000-000000000741'
    );
    raise exception 'Removing the membership unexpectedly reopened bootstrap.';
  exception
    when raise_exception then
      assert sqlerrm = 'BOOTSTRAP_ALREADY_COMPLETED';
  end;
end;
$$;

rollback;

select 'PASS: controlled Super Admin bootstrap checks' as result;