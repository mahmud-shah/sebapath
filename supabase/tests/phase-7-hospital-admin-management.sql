begin;

set local plpgsql.check_asserts = on;

do $$
begin
  assert current_user = 'postgres',
    'Run this test as postgres.';

  assert not exists (
    select 1
    from auth.users
    where id in (
      '99000000-0000-4000-8000-000000000771',
      '99000000-0000-4000-8000-000000000772'
    )
  ), 'A hospital-role test user ID is already in use.';
end;
$$;

insert into auth.users (id, email, is_anonymous)
values
  (
    '99000000-0000-4000-8000-000000000771',
    'sebapath-role-owner@example.invalid',
    false
  ),
  (
    '99000000-0000-4000-8000-000000000772',
    'sebapath-role-staff@example.invalid',
    false
  );

insert into sebapath_private.super_admins (user_id)
values ('99000000-0000-4000-8000-000000000771');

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
    '91000000-0000-4000-8000-000000000771',
    'phase-7-role-hospital-a',
    'পরীক্ষামূলক হাসপাতাল এ',
    'Role test hospital A',
    true,
    true
  ),
  (
    '91000000-0000-4000-8000-000000000772',
    'phase-7-role-hospital-b',
    'পরীক্ষামূলক হাসপাতাল বি',
    'Role test hospital B',
    false,
    true
  );

do $$
declare
  checked_role text;
begin
  foreach checked_role in array
    array['anon', 'authenticated', 'service_role']
  loop
    assert not has_table_privilege(
      checked_role,
      'sebapath_private.hospital_admin_audit_log',
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'
    ), format('%s has direct audit-log access.', checked_role);
  end loop;

  assert not has_function_privilege(
    'anon',
    'public.set_hospital_admin_status(uuid,uuid,boolean,bigint)',
    'EXECUTE'
  ), 'Anonymous callers must not execute assignments.';

  assert not has_function_privilege(
    'service_role',
    'public.set_hospital_admin_status(uuid,uuid,boolean,bigint)',
    'EXECUTE'
  ), 'The service role must not execute assignments.';
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000771';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000771","role":"authenticated","aal":"aal1"}';

do $$
begin
  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000771',
      '99000000-0000-4000-8000-000000000772',
      true,
      null
    );
    raise exception 'AAL1 unexpectedly allowed an assignment.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'SUPER_ADMIN_REQUIRED';
  end;
end;
$$;

set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000771","role":"authenticated","aal":"aal2"}';

do $$
begin
  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000771',
      '99000000-0000-4000-8000-000000000772',
      true,
      null
    );
    raise exception 'An unconfirmed account unexpectedly received a role.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'ADMIN_USER_NOT_ELIGIBLE';
  end;
end;
$$;

reset role;

update auth.users
set email_confirmed_at = now()
where id = '99000000-0000-4000-8000-000000000772';

set local role authenticated;

do $$
begin
  assert public.set_hospital_admin_status(
    '91000000-0000-4000-8000-000000000771',
    '99000000-0000-4000-8000-000000000772',
    true,
    null
  ) = 0, 'Hospital A assignment failed.';

  assert public.set_hospital_admin_status(
    '91000000-0000-4000-8000-000000000772',
    '99000000-0000-4000-8000-000000000772',
    true,
    null
  ) = 0, 'Inactive hospital B assignment failed.';

  assert public.set_hospital_admin_status(
    '91000000-0000-4000-8000-000000000771',
    '99000000-0000-4000-8000-000000000772',
    true,
    0
  ) = 0, 'An unchanged assignment must preserve its revision.';

  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000771',
      '99000000-0000-4000-8000-000000000772',
      false,
      9
    );
    raise exception 'A stale revision unexpectedly changed an assignment.';
  exception
    when raise_exception then
      assert sqlerrm = 'ROLE_CHANGE_CONFLICT';
  end;
end;
$$;

reset role;

update auth.users
set banned_until = now() + interval '1 day'
where id = '99000000-0000-4000-8000-000000000772';

set local role authenticated;

do $$
begin
  assert public.set_hospital_admin_status(
    '91000000-0000-4000-8000-000000000771',
    '99000000-0000-4000-8000-000000000772',
    false,
    0
  ) = 1, 'A banned account must still be revocable.';

  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000771',
      '99000000-0000-4000-8000-000000000772',
      true,
      1
    );
    raise exception 'A banned account was unexpectedly reactivated.';
  exception
    when invalid_parameter_value then
      assert sqlerrm = 'ADMIN_USER_NOT_ELIGIBLE';
  end;
end;
$$;

reset role;

update auth.users
set banned_until = null
where id = '99000000-0000-4000-8000-000000000772';

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000772';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000772","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000771'
  ) is false, 'Revoked hospital A access remains available.';

  assert sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000772'
  ) is true, 'Revoking A incorrectly removed hospital B access.';

  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000771',
      '99000000-0000-4000-8000-000000000772',
      true,
      1
    );
    raise exception 'Hospital staff unexpectedly restored their own access.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'SUPER_ADMIN_REQUIRED';
  end;
end;
$$;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000771';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000771","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert public.set_hospital_admin_status(
    '91000000-0000-4000-8000-000000000771',
    '99000000-0000-4000-8000-000000000772',
    true,
    1
  ) = 2, 'Eligible staff reactivation failed.';
end;
$$;

reset role;

update sebapath_private.super_admins
set is_active = false
where user_id = '99000000-0000-4000-8000-000000000771';

set local role authenticated;

do $$
begin
  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000772',
      '99000000-0000-4000-8000-000000000772',
      false,
      0
    );
    raise exception 'A revoked Super Admin unexpectedly changed an assignment.';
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
    from sebapath_private.hospital_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000771'
  ) = 4, 'Exactly four successful assignment changes should be audited.';

  assert (
    select count(*)
    from sebapath_private.hospital_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000771'
      and target_user_id = '99000000-0000-4000-8000-000000000772'
      and previous_active is null
      and next_active = true
      and previous_revision is null
      and next_revision = 0
  ) = 2, 'The two initial assignment events are incorrect.';

  assert exists (
    select 1
    from sebapath_private.hospital_admin_audit_log
    where actor_user_id = '99000000-0000-4000-8000-000000000771'
      and target_user_id = '99000000-0000-4000-8000-000000000772'
      and hospital_id = '91000000-0000-4000-8000-000000000771'
      and previous_active = true
      and next_active = false
      and previous_revision = 0
      and next_revision = 1
  ), 'The revocation event is incorrect.';

  assert exists (
    select 1
    from public.hospital_admins
    where hospital_id = '91000000-0000-4000-8000-000000000771'
      and user_id = '99000000-0000-4000-8000-000000000772'
      and is_active = true
      and revision = 2
  ), 'Hospital A final membership is incorrect.';

  assert exists (
    select 1
    from public.hospital_admins
    where hospital_id = '91000000-0000-4000-8000-000000000772'
      and user_id = '99000000-0000-4000-8000-000000000772'
      and is_active = true
      and revision = 0
  ), 'Hospital B membership was unexpectedly changed.';
end;
$$;

rollback;

select 'PASS: audited hospital administrator role management' as result;