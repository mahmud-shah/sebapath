begin;

set local plpgsql.check_asserts = on;

do $$
begin
  assert current_user = 'postgres',
    'Run this test as postgres.';

  assert not exists (
    select 1 from sebapath_private.super_admins
  ), 'Run this initial test before bootstrapping real Super Admins.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000711',
      '99000000-0000-4000-8000-000000000712',
      '99000000-0000-4000-8000-000000000713'
    )
  ), 'A temporary test user ID is already in use.';
end;
$$;

insert into auth.users (id)
values
  ('99000000-0000-4000-8000-000000000711'),
  ('99000000-0000-4000-8000-000000000712'),
  ('99000000-0000-4000-8000-000000000713');

insert into sebapath_private.super_admins (user_id)
values ('99000000-0000-4000-8000-000000000711');

do $$
declare
  checked_role text;
  checked_table text;
begin
  foreach checked_role in array
    array['anon', 'authenticated', 'service_role']
  loop
    foreach checked_table in array
      array[
        'sebapath_private.admin_role_lock',
        'sebapath_private.super_admin_audit_log'
      ]
    loop
      assert not has_table_privilege(
        checked_role,
        checked_table,
        'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'
      ), format('%s has direct access to %s.', checked_role, checked_table);
    end loop;
  end loop;

  assert not has_function_privilege(
    'anon',
    'public.set_super_admin_status(uuid,boolean,bigint)',
    'EXECUTE'
  ), 'Anonymous callers must not execute role changes.';

  assert not has_function_privilege(
    'service_role',
    'public.set_super_admin_status(uuid,boolean,bigint)',
    'EXECUTE'
  ), 'The service role must not execute role changes.';
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000711';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000711","role":"authenticated","aal":"aal1"}';

do $$
begin
  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000712', true, null
    );
    raise exception 'AAL1 unexpectedly allowed a role change.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'SUPER_ADMIN_REQUIRED';
  end;
end;
$$;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000713';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000713","role":"authenticated","aal":"aal2"}';

do $$
begin
  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000713', true, null
    );
    raise exception 'An ordinary user unexpectedly assigned their own role.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'SUPER_ADMIN_REQUIRED';
  end;
end;
$$;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000711';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000711","role":"authenticated","aal":"aal2"}';

do $$
begin
  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000711', false, 0
    );
    raise exception 'The last Super Admin was unexpectedly disabled.';
  exception
    when raise_exception then
      assert sqlerrm = 'LAST_SUPER_ADMIN';
  end;

  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000712', true, null
  ) = 0, 'A new membership must start at revision zero.';

  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000712', false, null
    );
    raise exception 'A stale creation request unexpectedly changed a role.';
  exception
    when raise_exception then
      assert sqlerrm = 'ROLE_CHANGE_CONFLICT';
  end;

  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000712', false, 0
  ) = 1, 'Disabling a membership must increment its revision.';

  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000711', false, 0
    );
    raise exception 'An inactive backup incorrectly satisfied last-admin protection.';
  exception
    when raise_exception then
      assert sqlerrm = 'LAST_SUPER_ADMIN';
  end;

  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000712', true, 1
  ) = 2, 'Reactivation must increment the revision.';

  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000712', false, 0
    );
    raise exception 'An old revision unexpectedly overwrote a newer decision.';
  exception
    when raise_exception then
      assert sqlerrm = 'ROLE_CHANGE_CONFLICT';
  end;

  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000712', true, 2
  ) = 2, 'An unchanged status must preserve its revision.';

  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000711', false, 0
  ) = 1, 'Self-revocation is allowed when another active Super Admin remains.';
end;
$$;

do $$
begin
  assert sebapath_private.is_super_admin() is false,
    'The revoked caller still has Super Admin authority.';

  begin
    perform public.set_super_admin_status(
      '99000000-0000-4000-8000-000000000711', true, 1
    );
    raise exception 'A revoked caller unexpectedly restored their role.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'SUPER_ADMIN_REQUIRED';
  end;
end;
$$;

reset role;

do $$
begin
  assert (
    select count(*)
    from sebapath_private.super_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000711'
  ) = 4, 'Only the four successful state changes should be audited.';

  assert exists (
    select 1
    from sebapath_private.super_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000711'
      and target_user_id = '99000000-0000-4000-8000-000000000712'
      and previous_active is null
      and next_active = true
      and previous_revision is null
      and next_revision = 0
  ), 'The initial grant audit event is missing or incorrect.';

  assert (
    select count(*)
    from sebapath_private.super_admins
    where is_active = true
  ) = 1, 'Exactly one active Super Admin should remain.';

  assert exists (
    select 1
    from sebapath_private.super_admins
    where user_id = '99000000-0000-4000-8000-000000000712'
      and is_active = true
      and revision = 2
  ), 'The remaining Super Admin state is incorrect.';
end;
$$;

rollback;

select 'PASS: Super Admin role management checks' as result;