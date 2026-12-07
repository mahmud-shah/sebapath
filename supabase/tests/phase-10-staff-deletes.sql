do $test$
#variable_conflict use_variable
declare
  super_admin_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  removed_admin_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
  room_id uuid := gen_random_uuid();
  payment_room_id uuid := gen_random_uuid();
  reported_room_id uuid := gen_random_uuid();
  test_id uuid := gen_random_uuid();
  item_id uuid := gen_random_uuid();
  test_notice_id uuid := gen_random_uuid();
  room_notice_id uuid := gen_random_uuid();
  other_department_id uuid := gen_random_uuid();
  result jsonb;
  audit record;
  function_name text;
  column_name text;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach function_name in array array[
    'public.delete_staff_hospital(uuid,bigint)',
    'public.delete_staff_department(uuid,uuid,bigint)',
    'public.delete_staff_room(uuid,uuid,bigint)',
    'public.delete_staff_test(uuid,uuid,bigint)',
    'public.delete_staff_checklist_item(uuid,uuid,bigint)',
    'public.delete_staff_notice(uuid,uuid,bigint)'
  ] loop
    assert has_function_privilege('authenticated', function_name, 'EXECUTE')
      and not has_function_privilege('anon', function_name, 'EXECUTE')
      and not has_function_privilege('service_role', function_name, 'EXECUTE'),
      format('%s must be available to signed-in staff only.', function_name);
  end loop;

  foreach function_name in array array[
    'sebapath_private.begin_staff_deletion()',
    'sebapath_private.lock_staff_deletion_hospital(uuid)'
  ] loop
    assert not has_function_privilege('anon', function_name, 'EXECUTE')
      and not has_function_privilege('authenticated', function_name, 'EXECUTE')
      and not has_function_privilege('service_role', function_name, 'EXECUTE'),
      format('%s must not be callable directly.', function_name);
  end loop;

  foreach column_name in array array[
    'hospital_audit_log', 'department_audit_log', 'room_audit_log',
    'test_audit_log', 'checklist_item_audit_log', 'notice_audit_log'
  ] loop
    assert (
      select attnotnull
      from pg_catalog.pg_attribute
      where attrelid = format('sebapath_private.%I', column_name)::regclass
        and attname = 'next_value'
    ) = false, format('%s must accept a deletion without next_value.', column_name);
  end loop;

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values
      (super_admin_id, 'delete-super-' || super_admin_id::text || '@example.invalid', now(), false),
      (admin_id, 'delete-admin-' || admin_id::text || '@example.invalid', now(), false),
      (removed_admin_id, 'delete-removed-' || removed_admin_id::text || '@example.invalid', now(), false);

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (super_admin_id, true, 0);

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'deletes-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Deletes A', false, true),
      (hospital_b_id, 'deletes-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Deletes B', false, false);

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values
      (hospital_a_id, admin_id, true, 0),
      (hospital_b_id, admin_id, true, 0),
      (hospital_b_id, removed_admin_id, false, 0);

    insert into public.departments (department_id, hospital_id, slug, name_bn, name_en)
    values
      (department_id, hospital_a_id, 'radiology', 'রেডিওলজি', 'Radiology'),
      (other_department_id, hospital_b_id, 'radiology', 'রেডিওলজি', 'Radiology');

    insert into public.rooms (
      room_id, hospital_id, department_id, slug,
      name_bn, name_en, building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number, is_active
    )
    values
      (room_id, hospital_a_id, department_id, 'room-101', 'কক্ষ ১০১', 'Room 101',
       'মূল ভবন', 'Main Building', 1, 'প্রথম তলা', 'First Floor', '101', true),
      (payment_room_id, hospital_a_id, null, 'cash-1', 'ক্যাশ ১', 'Cash 1',
       'মূল ভবন', 'Main Building', 0, 'নিচতলা', 'Ground Floor', '1', true),
      (reported_room_id, hospital_a_id, null, 'room-102', 'কক্ষ ১০২', 'Room 102',
       'মূল ভবন', 'Main Building', 1, 'প্রথম তলা', 'First Floor', '102', true);

    insert into public.tests (
      test_id, hospital_id, department_id, room_id, payment_room_id, slug,
      name_bn, name_en, explanation_bn, explanation_en
    )
    values (
      test_id, hospital_a_id, department_id, room_id, payment_room_id, 'x-ray',
      'এক্স-রে', 'X-ray', 'ব্যাখ্যা', 'Explanation'
    );

    insert into public.test_aliases (hospital_id, test_id, alias, language)
    values (hospital_a_id, test_id, 'xray', 'banglish');

    insert into public.test_preparations (
      hospital_id, test_id, instruction_bn, instruction_en, display_order
    )
    values (hospital_a_id, test_id, 'ধাতব জিনিস খুলে রাখুন।', 'Remove metal items.', 1);

    insert into public.checklist_items (item_id, hospital_id, slug, name_bn, name_en, is_active)
    values (item_id, hospital_a_id, 'prescription', 'ব্যবস্থাপত্র', 'Prescription', true);

    insert into public.test_checklist_items (hospital_id, test_id, item_id)
    values (hospital_a_id, test_id, item_id);

    insert into public.notices (
      notice_id, hospital_id, test_id, room_id, title_bn, title_en, message_bn, message_en
    )
    values
      (test_notice_id, hospital_a_id, test_id, null, 'নোটিশ', 'Notice', 'বার্তা', 'Message'),
      (room_notice_id, hospital_a_id, null, room_id, 'নোটিশ', 'Notice', 'বার্তা', 'Message');

    insert into public.broker_reports (hospital_id, room_id, category)
    values (hospital_a_id, reported_room_id, 'overcharging');

    insert into sebapath_private.staff_invites (
      token_hash, email, hospital_id, created_by, created_at, expires_at, status,
      revoked_by, revoked_at
    )
    values
      (sha256(convert_to('revoked-' || gen_random_uuid()::text, 'UTF8')),
       'revoked-' || gen_random_uuid()::text || '@example.invalid', hospital_b_id,
       super_admin_id, now() - interval '3 days', now() - interval '1 day', 'revoked',
       super_admin_id, now() - interval '2 days'),
      (sha256(convert_to('expired-' || gen_random_uuid()::text, 'UTF8')),
       'expired-' || gen_random_uuid()::text || '@example.invalid', hospital_b_id,
       super_admin_id, now() - interval '3 days', now() - interval '1 day', 'pending',
       null, null);

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal1')::text,
      true
    );
    execute 'set local role authenticated';

    begin
      perform public.delete_staff_notice(hospital_a_id, test_notice_id, 0);
      raise exception 'FAIL: an aal1 deletion was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Deleting must require MFA.';
    end;

    execute 'reset role';
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    begin
      perform public.delete_staff_notice(hospital_a_id, test_notice_id, 0);
      raise exception 'FAIL: a hospital admin deleted a notice.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may delete a notice.';
    end;

    begin
      perform public.delete_staff_hospital(hospital_b_id, 0);
      raise exception 'FAIL: a hospital admin deleted a hospital.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may delete a hospital.';
    end;

    begin
      delete from public.notices where notice_id = test_notice_id;
      raise exception 'FAIL: a direct delete was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    execute 'reset role';
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal2')::text,
      true
    );
    execute 'set local role authenticated';

    begin
      perform public.delete_staff_room(hospital_a_id, room_id, null);
      raise exception 'FAIL: a deletion without a revision was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_ROOM_DELETION', 'A missing revision must be rejected.';
    end;

    begin
      perform public.delete_staff_test(hospital_a_id, test_id, -1);
      raise exception 'FAIL: a negative revision was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_TEST_DELETION', 'A negative revision must be rejected.';
    end;

    begin
      perform public.delete_staff_department(gen_random_uuid(), department_id, 0);
      raise exception 'FAIL: a missing hospital was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    begin
      perform public.delete_staff_department(hospital_b_id, department_id, 0);
      raise exception 'FAIL: a department was deleted through another hospital.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'DEPARTMENT_NOT_FOUND', 'Records must stay within their hospital.';
    end;

    begin
      perform public.delete_staff_checklist_item(hospital_a_id, gen_random_uuid(), 0);
      raise exception 'FAIL: a missing checklist item was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'CHECKLIST_ITEM_NOT_FOUND', 'A missing item must be reported.';
    end;

    begin
      perform public.delete_staff_notice(hospital_a_id, test_notice_id, 7);
      raise exception 'FAIL: a stale revision was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'NOTICE_CHANGE_CONFLICT', 'A stale revision must conflict.';
    end;

    result := public.delete_staff_department(hospital_a_id, department_id, 0);
    assert result = '{"status": "in-use", "usage": {"rooms": 1, "tests": 1}}'::jsonb,
      format('Unexpected department usage: %s', result);

    result := public.delete_staff_room(hospital_a_id, room_id, 0);
    assert result = '{"status": "in-use", "usage": {"tests": 1, "notices": 1, "broker_reports": 0}}'::jsonb,
      format('Unexpected room usage: %s', result);

    result := public.delete_staff_room(hospital_a_id, payment_room_id, 0);
    assert result = '{"status": "in-use", "usage": {"tests": 1, "notices": 0, "broker_reports": 0}}'::jsonb,
      'A payment room must count as used by its tests.';

    result := public.delete_staff_room(hospital_a_id, reported_room_id, 0);
    assert result = '{"status": "in-use", "usage": {"tests": 0, "notices": 0, "broker_reports": 1}}'::jsonb,
      'A room named in a broker report must not be deleted.';

    result := public.delete_staff_test(hospital_a_id, test_id, 0);
    assert result = '{"status": "in-use", "usage": {"notices": 1}}'::jsonb,
      format('Unexpected test usage: %s', result);

    result := public.delete_staff_checklist_item(hospital_a_id, item_id, 0);
    assert result = '{"status": "in-use", "usage": {"tests": 1}}'::jsonb,
      format('Unexpected checklist item usage: %s', result);

    result := public.delete_staff_hospital(hospital_a_id, 0);
    assert result = jsonb_build_object(
      'status', 'in-use',
      'usage', jsonb_build_object(
        'departments', 1, 'rooms', 3, 'tests', 1, 'checklist_items', 1,
        'notices', 2, 'broker_reports', 1, 'admins', 1, 'invites', 0
      )
    ), format('Unexpected hospital usage: %s', result);

    execute 'reset role';

    assert (select count(*) from public.tests where tests.test_id = test_id) = 1
      and (select count(*) from public.rooms where hospital_id = hospital_a_id) = 3
      and (select count(*) from public.departments where hospital_id = hospital_a_id) = 1,
      'A blocked deletion must not change anything.';

    assert not exists (
      select 1 from sebapath_private.department_audit_log where hospital_id = hospital_a_id
    ) and not exists (
      select 1 from sebapath_private.room_audit_log where hospital_id = hospital_a_id
    ), 'A blocked deletion must not be audited.';

    execute 'set local role authenticated';

    result := public.delete_staff_notice(hospital_a_id, test_notice_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'The test notice must be deleted.';

    result := public.delete_staff_test(hospital_a_id, test_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'An unused test must be deleted.';

    result := public.delete_staff_checklist_item(hospital_a_id, item_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'An unused checklist item must be deleted.';

    result := public.delete_staff_notice(hospital_a_id, room_notice_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'The room notice must be deleted.';

    result := public.delete_staff_room(hospital_a_id, room_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'An unused room must be deleted.';

    result := public.delete_staff_department(hospital_a_id, department_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'An unused department must be deleted.';

    begin
      perform public.delete_staff_notice(hospital_a_id, test_notice_id, 0);
      raise exception 'FAIL: a notice was deleted twice.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'NOTICE_NOT_FOUND', 'A deleted notice must not be found again.';
    end;

    execute 'reset role';

    assert not exists (select 1 from public.test_aliases where test_aliases.test_id = test_id)
      and not exists (select 1 from public.test_preparations where test_preparations.test_id = test_id)
      and not exists (
        select 1 from public.test_checklist_items where test_checklist_items.test_id = test_id
      ), 'A deleted test must take its own search names, steps and checklist links.';

    select * into audit
    from sebapath_private.test_audit_log
    where test_audit_log.test_id = test_id;

    assert audit.actor_user_id = super_admin_id
      and audit.next_value is null
      and audit.previous_value ->> 'slug' = 'x-ray'
      and jsonb_array_length(audit.previous_value -> 'aliases') = 1
      and jsonb_array_length(audit.previous_value -> 'preparations') = 1
      and jsonb_array_length(audit.previous_value -> 'checklist_items') = 1,
      'A test deletion must be audited with its own records.';

    assert (
      select count(*) from sebapath_private.notice_audit_log
      where hospital_id = hospital_a_id and next_value is null
    ) = 2
      and (
        select count(*) from sebapath_private.room_audit_log
        where room_audit_log.room_id = room_id and next_value is null
      ) = 1
      and (
        select count(*) from sebapath_private.department_audit_log
        where department_audit_log.department_id = department_id and next_value is null
      ) = 1
      and (
        select count(*) from sebapath_private.checklist_item_audit_log
        where checklist_item_audit_log.item_id = item_id and next_value is null
      ) = 1,
      'Every deletion must be audited.';

    execute 'set local role authenticated';

    result := public.delete_staff_hospital(hospital_b_id, 0);
    assert result = jsonb_build_object(
      'status', 'in-use',
      'usage', jsonb_build_object(
        'departments', 1, 'rooms', 0, 'tests', 0, 'checklist_items', 0,
        'notices', 0, 'broker_reports', 0, 'admins', 1, 'invites', 0
      )
    ), format('Removed admins and closed invites must not block: %s', result);

    result := public.delete_staff_department(hospital_b_id, other_department_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'The other department must be deleted.';

    execute 'reset role';

    update public.hospital_admins
    set is_active = false
    where hospital_id = hospital_b_id
      and user_id = admin_id;

    execute 'set local role authenticated';

    begin
      perform public.delete_staff_hospital(hospital_b_id, 5);
      raise exception 'FAIL: a stale hospital revision was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'HOSPITAL_CHANGE_CONFLICT', 'A stale hospital revision must conflict.';
    end;

    result := public.delete_staff_hospital(hospital_b_id, 0);
    assert result = '{"status": "deleted"}'::jsonb, 'An empty hospital must be deleted.';

    execute 'reset role';

    assert not exists (select 1 from public.hospitals where hospital_id = hospital_b_id)
      and not exists (select 1 from public.hospital_admins where hospital_id = hospital_b_id)
      and not exists (
        select 1 from sebapath_private.staff_invites where hospital_id = hospital_b_id
      ), 'A deleted hospital must take its removed admins and closed invites.';

    select * into audit
    from sebapath_private.hospital_audit_log
    where hospital_id = hospital_b_id;

    assert audit.actor_user_id = super_admin_id
      and audit.next_value is null
      and audit.previous_value ->> 'name_en' = 'Deletes B'
      and jsonb_array_length(audit.previous_value -> 'removed_admins') = 2
      and jsonb_array_length(audit.previous_value -> 'closed_invites') = 2
      and not (audit.previous_value -> 'closed_invites' -> 0 ? 'token_hash'),
      'A hospital deletion must be audited without invite tokens.';

    assert exists (select 1 from public.hospitals where hospital_id = hospital_a_id)
      and exists (select 1 from public.broker_reports where hospital_id = hospital_a_id),
      'Other hospitals and broker reports must be kept.';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_STAFF_DELETE_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_STAFF_DELETE_TEST_FIXTURES' then
        raise;
      end if;
  end;

  execute 'reset role';

  assert completed, 'The staff deletion test did not reach its end.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'Test hospitals were not rolled back.';

  raise notice 'PASS: staff deletion checks';
end;
$test$;
