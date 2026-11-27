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
      '99000000-0000-4000-8000-000000000751',
      '99000000-0000-4000-8000-000000000752'
    )
  ), 'A hospital-access test user ID is already in use.';
end;
$$;

insert into auth.users (id, email, email_confirmed_at)
values
  (
    '99000000-0000-4000-8000-000000000751',
    'super-admin-access-751@example.invalid',
    now() - interval '1 minute'
  ),
  (
    '99000000-0000-4000-8000-000000000752',
    'super-admin-access-752@example.invalid',
    now() - interval '1 minute'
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
    '91000000-0000-4000-8000-000000000751',
    'phase-7-access-a',
    'পরীক্ষামূলক হাসপাতাল এ',
    'Phase 7 hospital A',
    true,
    true
  ),
  (
    '91000000-0000-4000-8000-000000000752',
    'phase-7-access-b',
    'পরীক্ষামূলক হাসপাতাল বি',
    'Phase 7 hospital B',
    false,
    true
  );

insert into public.departments (
  department_id,
  hospital_id,
  slug,
  name_bn,
  name_en,
  is_active
)
values
  (
    '92000000-0000-4000-8000-000000000751',
    '91000000-0000-4000-8000-000000000751',
    'phase-7-department',
    'পরীক্ষামূলক বিভাগ',
    'Phase 7 department A',
    true
  ),
  (
    '92000000-0000-4000-8000-000000000752',
    '91000000-0000-4000-8000-000000000752',
    'phase-7-department',
    'পরীক্ষামূলক বিভাগ',
    'Phase 7 department B',
    true
  );

insert into public.broker_reports (
  report_id,
  hospital_id,
  category
)
values
  (
    '96000000-0000-4000-8000-000000000751',
    '91000000-0000-4000-8000-000000000751',
    'overcharging'
  ),
  (
    '96000000-0000-4000-8000-000000000752',
    '91000000-0000-4000-8000-000000000752',
    'overcharging'
  );

insert into public.hospital_admins (hospital_id, user_id)
values (
  '91000000-0000-4000-8000-000000000751',
  '99000000-0000-4000-8000-000000000751'
);

insert into sebapath_private.super_admins (user_id)
values ('99000000-0000-4000-8000-000000000752');

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000752';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000752","role":"authenticated","aal":"aal1"}';

do $$
declare
  affected integer;
begin
  assert sebapath_private.can_manage_hospital(
    '91000000-0000-4000-8000-000000000751'
  ) is false, 'AAL1 must not grant hospital-management authority.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = '91000000-0000-4000-8000-000000000752'
  ), 'AAL1 exposed an inactive hospital.';

  assert not exists (
    select 1 from public.broker_reports
  ), 'AAL1 exposed private reports.';

  begin
    update public.departments
    set name_en = 'Unauthorized update'
    where department_id = '92000000-0000-4000-8000-000000000751';
    raise exception 'Direct department update unexpectedly succeeded.';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000752","role":"authenticated","aal":"aal2"}';

do $$
declare
  affected integer;
begin
  assert sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000751'
  ) is false, 'Super Admin authority must not fabricate hospital membership.';

  assert sebapath_private.can_manage_hospital(
    '91000000-0000-4000-8000-000000000751'
  ) is true, 'Super Admin cannot manage hospital A.';

  assert sebapath_private.can_manage_hospital(
    '91000000-0000-4000-8000-000000000752'
  ) is true, 'Super Admin cannot manage inactive hospital B.';

  assert sebapath_private.can_manage_hospital(null) is false,
    'A null hospital must not grant authority.';

  assert (
    select count(*)
    from public.hospitals
    where hospital_id in (
      '91000000-0000-4000-8000-000000000751',
      '91000000-0000-4000-8000-000000000752'
    )
  ) = 2, 'Super Admin must see both fixture hospitals.';

  begin
    update public.departments
    set name_en = 'Reviewed by Super Admin'
    where department_id in (
      '92000000-0000-4000-8000-000000000751',
      '92000000-0000-4000-8000-000000000752'
    );
    raise exception 'Direct department update unexpectedly succeeded.';
  exception
    when insufficient_privilege then null;
  end;

  assert public.set_staff_broker_report_status(
    '91000000-0000-4000-8000-000000000751',
    '96000000-0000-4000-8000-000000000751',
    'reviewed',
    0
  ) ->> 'status' = 'reviewed'
    and public.set_staff_broker_report_status(
      '91000000-0000-4000-8000-000000000752',
      '96000000-0000-4000-8000-000000000752',
      'reviewed',
      0
    ) ->> 'status' = 'reviewed', 'Super Admin must review both fixture reports.';

  begin
    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    values (
      '92000000-0000-4000-8000-000000000753',
      '91000000-0000-4000-8000-000000000752',
      'phase-7-temporary-department',
      'অস্থায়ী বিভাগ',
      'Temporary department'
    );
    raise exception 'Direct department insertion unexpectedly succeeded.';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.departments
    where department_id = '92000000-0000-4000-8000-000000000752';
    raise exception 'Direct department deletion unexpectedly succeeded.';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000751';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000751","role":"authenticated","aal":"aal2"}';

do $$
declare
  affected integer;
begin
  assert sebapath_private.can_manage_hospital(
    '91000000-0000-4000-8000-000000000751'
  ) is true, 'Hospital admin lost their assigned access.';

  assert sebapath_private.can_manage_hospital(
    '91000000-0000-4000-8000-000000000752'
  ) is false, 'Hospital admin gained cross-hospital authority.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = '91000000-0000-4000-8000-000000000752'
  ), 'Hospital admin can see an unassigned inactive hospital.';

  begin
    update public.departments
    set name_en = 'Reviewed by hospital admin'
    where department_id in (
      '92000000-0000-4000-8000-000000000751',
      '92000000-0000-4000-8000-000000000752'
    );
    raise exception 'Direct department update unexpectedly succeeded.';
  exception
    when insufficient_privilege then null;
  end;

  assert public.set_staff_broker_report_status(
    '91000000-0000-4000-8000-000000000751',
    '96000000-0000-4000-8000-000000000751',
    'closed',
    1
  ) ->> 'status' = 'closed', 'Hospital admin could not close an assigned report.';

  begin
    perform public.set_staff_broker_report_status(
      '91000000-0000-4000-8000-000000000752',
      '96000000-0000-4000-8000-000000000752',
      'closed',
      1
    );
    raise exception 'Hospital admin reviewed an unassigned report.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Unexpected rejection: ' || sqlerrm;
  end;

  begin
    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    values (
      '92000000-0000-4000-8000-000000000753',
      '91000000-0000-4000-8000-000000000752',
      'phase-7-forbidden-department',
      'অননুমোদিত বিভাগ',
      'Unauthorized department'
    );

    raise exception 'Cross-hospital insertion unexpectedly succeeded.';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;

reset role;

update sebapath_private.super_admins
set is_active = false
where user_id = '99000000-0000-4000-8000-000000000752';

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000752';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000752","role":"authenticated","aal":"aal2"}';

do $$
declare
  affected integer;
begin
  assert sebapath_private.can_manage_hospital(
    '91000000-0000-4000-8000-000000000751'
  ) is false, 'Revoked Super Admin retained management authority.';

  assert not exists (
    select 1 from public.broker_reports
  ), 'Revoked Super Admin retained report access.';

  begin
    update public.departments
    set name_en = 'Revoked update'
    where department_id = '92000000-0000-4000-8000-000000000751';
    raise exception 'Direct department update unexpectedly succeeded.';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
set local request.jwt.claim.sub = '';
set local request.jwt.claims = '{"role":"anon"}';

do $$
begin
  assert exists (
    select 1
    from public.hospitals
    where hospital_id = '91000000-0000-4000-8000-000000000751'
  ), 'Public access to the active hospital was lost.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = '91000000-0000-4000-8000-000000000752'
  ), 'Public access exposed the inactive hospital.';

  assert not exists (
    select 1
    from public.departments
    where department_id = '92000000-0000-4000-8000-000000000752'
  ), 'Public access exposed an inactive hospital department.';

  begin
    perform 1 from public.broker_reports;
    raise exception 'Anonymous report access unexpectedly succeeded.';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;

reset role;
rollback;

select 'PASS: Super Admin hospital access and hospital isolation' as result;
