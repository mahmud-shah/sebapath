begin;

set local plpgsql.check_asserts = on;

-- Temporary identities only. Everything is rolled back.
do $$
begin
  assert current_user = 'postgres',
    'Run this test as postgres.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000702',
      '99000000-0000-4000-8000-000000000703'
    )
  ), 'A temporary test user ID is already in use.';
end;
$$;

insert into auth.users (id)
values
  ('99000000-0000-4000-8000-000000000702'),
  ('99000000-0000-4000-8000-000000000703');

insert into sebapath_private.super_admins (user_id)
values ('99000000-0000-4000-8000-000000000702');

-- Verify direct table access is denied for all application roles.
do $$
declare
  checked_role text;
  checked_privilege text;
begin
  foreach checked_role in array
    array['anon', 'authenticated', 'service_role']
  loop
    foreach checked_privilege in array
      array[
        'SELECT',
        'INSERT',
        'UPDATE',
        'DELETE',
        'TRUNCATE',
        'REFERENCES',
        'TRIGGER'
      ]
    loop
      assert not has_table_privilege(
        checked_role,
        'sebapath_private.super_admins',
        checked_privilege
      ), format(
        '%s unexpectedly has %s on the Super Admin registry.',
        checked_role,
        checked_privilege
      );
    end loop;
  end loop;

  assert has_function_privilege(
    'authenticated',
    'sebapath_private.is_super_admin()',
    'EXECUTE'
  ), 'Authenticated sessions need access to the identity helper.';

  assert not has_function_privilege(
    'anon',
    'sebapath_private.is_super_admin()',
    'EXECUTE'
  ), 'Anonymous sessions must not execute the identity helper.';

  assert not has_function_privilege(
    'service_role',
    'sebapath_private.is_super_admin()',
    'EXECUTE'
  ), 'The service role must not execute the identity helper.';

  assert (
    select relrowsecurity
    from pg_class
    where oid = 'sebapath_private.super_admins'::regclass
  ), 'RLS must be enabled on the registry.';
end;
$$;

set local role authenticated;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000702';

-- A real membership without MFA must not grant authority.
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000702","role":"authenticated"}';

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'Missing AAL must deny Super Admin authority.';
end;
$$;

set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000702","role":"authenticated","aal":"aal1"}';

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'AAL1 must deny Super Admin authority.';
end;
$$;

-- Active membership plus MFA must be recognized.
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000702","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_super_admin() is true,
    'Active membership with AAL2 must be recognized.';

  -- Even a recognized Super Admin has no direct registry access.
  begin
    perform 1 from sebapath_private.super_admins;
    raise exception 'Direct registry reads unexpectedly succeeded.';
  exception
    when insufficient_privilege then
      null;
  end;

  begin
    insert into sebapath_private.super_admins (user_id)
    values ('99000000-0000-4000-8000-000000000703');

    raise exception 'Direct role assignment unexpectedly succeeded.';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;

-- An ordinary user cannot claim authority through metadata.
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000703';

set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000703","role":"authenticated","aal":"aal2","user_metadata":{"role":"super_admin","is_super_admin":true}}';

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'MFA and user metadata must not replace registry membership.';
end;
$$;

-- Revocation must take effect with the same authenticated identity.
reset role;

update sebapath_private.super_admins
set is_active = false
where user_id = '99000000-0000-4000-8000-000000000702';

set local role authenticated;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000702';

set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000702","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'Inactive membership must deny authority despite AAL2.';
end;
$$;

-- No authenticated identity must mean no authority.
set local request.jwt.claim.sub = '';
set local request.jwt.claims =
  '{"role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'Missing user identity must deny authority.';
end;
$$;

-- Auth deletion must not silently remove a registry membership.
reset role;

do $$
begin
  begin
    delete from auth.users
    where id = '99000000-0000-4000-8000-000000000702';

    raise exception 'Auth deletion unexpectedly removed a registered user.';
  exception
    when foreign_key_violation then
      null;
  end;
end;
$$;

rollback;

select 'PASS: private Super Admin registry checks' as result;