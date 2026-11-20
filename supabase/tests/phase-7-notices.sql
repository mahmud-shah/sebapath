do $test$
declare
  test_user_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  department_a_id uuid := gen_random_uuid();
  department_b_id uuid := gen_random_uuid();
  test_a_id uuid := gen_random_uuid();
  test_b_id uuid := gen_random_uuid();
  room_a_id uuid := gen_random_uuid();
  room_b_id uuid := gen_random_uuid();
  notice_b_id uuid := gen_random_uuid();
  created jsonb;
  saved jsonb;
  scheduled jsonb;
  expired jsonb;
  inactive jsonb;
  listing jsonb;
  audit_count integer;
  completed boolean := false;
  save_signature text :=
    'public.save_staff_notice(uuid,uuid,uuid,uuid,text,text,text,text,text,timestamptz,timestamptz,boolean,bigint)';
  get_signature text := 'public.get_staff_notices(uuid)';
  role_name text;
  invalid record;
  single record;
  current jsonb;
  expected_revision integer := 1;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(role_name, save_signature, 'execute'),
      format('%s must not save notices.', role_name);
    assert not has_function_privilege(role_name, get_signature, 'execute'),
      format('%s must not list staff notices.', role_name);
  end loop;

  assert has_function_privilege('authenticated', save_signature, 'execute')
    and has_function_privilege('authenticated', get_signature, 'execute'),
    'Authenticated users must be able to call the notice functions.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(role_name, 'sebapath_private.set_notice_revision()', 'execute')
      and not has_function_privilege(
        role_name, 'sebapath_private.notice_value(public.notices)', 'execute'
      ),
      format('%s must not execute the private notice functions.', role_name);

    assert not has_any_column_privilege(role_name, 'public.notices', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.notices', 'UPDATE')
      and not has_table_privilege(role_name, 'public.notices', 'DELETE')
      and not has_table_privilege(role_name, 'public.notices', 'TRUNCATE'),
      format('%s must not write notices directly.', role_name);
  end loop;

  assert has_table_privilege('anon', 'public.notices', 'SELECT'),
    'Patients must still be able to read notices.';

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values (
      test_user_id,
      'notices-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'notices-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Notices A', true, true),
      (hospital_b_id, 'notices-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Notices B', true, true);

    insert into public.departments (department_id, hospital_id, slug, name_bn, name_en)
    values
      (department_a_id, hospital_a_id, 'radiology', 'রেডিওলজি', 'Radiology'),
      (department_b_id, hospital_b_id, 'radiology', 'রেডিওলজি', 'Radiology');

    insert into public.tests (
      test_id, hospital_id, department_id, slug,
      name_bn, name_en, explanation_bn, explanation_en
    )
    values
      (test_a_id, hospital_a_id, department_a_id, 'x-ray',
       'এক্স-রে', 'X-ray', 'ব্যাখ্যা', 'Explanation'),
      (test_b_id, hospital_b_id, department_b_id, 'x-ray',
       'এক্স-রে', 'X-ray', 'ব্যাখ্যা', 'Explanation');

    insert into public.rooms (
      room_id, hospital_id, department_id, slug,
      name_bn, name_en, building_name_bn, building_name_en,
      floor_number, floor_label_bn, floor_label_en, room_number,
      is_active
    )
    values
      (room_a_id, hospital_a_id, null, 'room-101', 'কক্ষ ১০১', 'Room 101',
       'মূল ভবন', 'Main Building', 1, 'প্রথম তলা', 'First Floor', '101', true),
      (room_b_id, hospital_b_id, null, 'room-101', 'কক্ষ ১০১', 'Room 101',
       'মূল ভবন', 'Main Building', 1, 'প্রথম তলা', 'First Floor', '101', true);

    insert into public.notices (
      notice_id, hospital_id, title_bn, title_en, message_bn, message_en, revision
    )
    values (
      notice_b_id, hospital_b_id, 'নোটিশ', 'Notice', 'বার্তা', 'Message', 41
    );

    assert (select revision from public.notices where notice_id = notice_b_id) = 0,
      'New notices must start at revision 0 whatever is supplied.';

    update public.notices set title_en = 'Hospital B notice', revision = 99
    where notice_id = notice_b_id;

    assert (select revision from public.notices where notice_id = notice_b_id) = 1,
      'Every update must add exactly one revision.';

    perform set_config('request.jwt.claim.sub', test_user_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_notices(hospital_a_id);
      raise exception 'FAIL: aal1 listing was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Listing must require MFA.';
    end;

    begin
      perform public.save_staff_notice(
        hospital_a_id, null, null, null, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: aal1 saving was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Saving must require MFA.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.save_staff_notice(
        hospital_a_id, null, null, null, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: an unassigned account saved a notice.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not allow saving.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_notices(hospital_a_id) = jsonb_build_object(
      'user_id', test_user_id, 'hospital_id', hospital_a_id, 'notices', '[]'::jsonb
    ), 'A hospital without notices must return an empty list.';

    created := public.save_staff_notice(
      hospital_a_id, null, test_a_id, room_a_id,
      ' এক্স-রে বন্ধ ', ' X-ray closed ', ' মেশিন মেরামত চলছে। ', ' The machine is under repair. ',
      'service_unavailable', null, null, true, null
    );

    assert created ->> 'hospital_id' = hospital_a_id::text
      and created ->> 'test_id' = test_a_id::text
      and created ->> 'room_id' = room_a_id::text
      and created ->> 'title_bn' = 'এক্স-রে বন্ধ'
      and created ->> 'title_en' = 'X-ray closed'
      and created ->> 'message_bn' = 'মেশিন মেরামত চলছে।'
      and created ->> 'message_en' = 'The machine is under repair.'
      and created ->> 'notice_type' = 'service_unavailable'
      and created -> 'ends_at' = 'null'::jsonb
      and created -> 'is_active' = 'true'::jsonb
      and created -> 'revision' = '0'::jsonb,
      'A new notice must be saved trimmed at revision 0.';

    assert (created ->> 'starts_at')::timestamptz = now(),
      'A missing start must use the database clock at the time of the request.';

    execute 'reset role';

    assert (
      select count(*) from public.notices
      where notice_id = (created ->> 'notice_id')::uuid
        and sebapath_private.notice_value(notices) = created
    ) = 1, 'The returned notice must match the stored row.';

    execute 'set local role authenticated';

    saved := public.save_staff_notice(
      hospital_a_id, (created ->> 'notice_id')::uuid, null, room_a_id,
      'এক্স-রে বন্ধ', 'X-ray closed', 'মেশিন মেরামত চলছে।', 'The machine is under repair.',
      'schedule_change', (created ->> 'starts_at')::timestamptz,
      (created ->> 'starts_at')::timestamptz + interval '2 days', true, 0
    );

    assert saved -> 'revision' = '1'::jsonb
      and saved -> 'test_id' = 'null'::jsonb
      and saved ->> 'notice_type' = 'schedule_change'
      and saved ->> 'starts_at' = created ->> 'starts_at'
      and (saved ->> 'ends_at')::timestamptz
        = (created ->> 'starts_at')::timestamptz + interval '2 days',
      'An update must keep the start, set the end, unlink the test and add one revision.';

    assert public.save_staff_notice(
      hospital_a_id, (created ->> 'notice_id')::uuid, null, room_a_id,
      ' এক্স-রে বন্ধ ', 'X-ray closed', 'মেশিন মেরামত চলছে।', 'The machine is under repair.',
      'schedule_change', (saved ->> 'starts_at')::timestamptz,
      (saved ->> 'ends_at')::timestamptz, true, 1
    ) = saved, 'An unchanged save must return the current notice.';

    current := saved;

    for single in
      select *
      from (
        values
          ('test', test_a_id, room_a_id, 'এক্স-রে বন্ধ', 'X-ray closed', 'মেশিন মেরামত চলছে।',
           'The machine is under repair.', 'schedule_change', 0, true),
          ('room', test_a_id, null::uuid, 'এক্স-রে বন্ধ', 'X-ray closed', 'মেশিন মেরামত চলছে।',
           'The machine is under repair.', 'schedule_change', 0, true),
          ('Bangla title', test_a_id, null, ' এক্স-রে কক্ষ বন্ধ ', 'X-ray closed',
           'মেশিন মেরামত চলছে।', 'The machine is under repair.', 'schedule_change', 0, true),
          ('English title', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', ' X-ray room closed ',
           'মেশিন মেরামত চলছে।', 'The machine is under repair.', 'schedule_change', 0, true),
          ('Bangla message', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', 'X-ray room closed',
           ' মেরামত চলছে। ', 'The machine is under repair.', 'schedule_change', 0, true),
          ('English message', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', 'X-ray room closed',
           'মেরামত চলছে।', ' Under repair. ', 'schedule_change', 0, true),
          ('type', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', 'X-ray room closed',
           'মেরামত চলছে।', 'Under repair.', 'relocation', 0, true),
          ('start', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', 'X-ray room closed',
           'মেরামত চলছে।', 'Under repair.', 'relocation', 1, true),
          ('end', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', 'X-ray room closed',
           'মেরামত চলছে।', 'Under repair.', 'relocation', 2, true),
          ('active', test_a_id, null, 'এক্স-রে কক্ষ বন্ধ', 'X-ray room closed',
           'মেরামত চলছে।', 'Under repair.', 'relocation', 2, false),
          ('restore', null, room_a_id, 'এক্স-রে বন্ধ', 'X-ray closed', 'মেশিন মেরামত চলছে।',
           'The machine is under repair.', 'schedule_change', 3, true)
      ) as cases(
        field, test_id, room_id, title_bn, title_en, message_bn, message_en, notice_type,
        window_step, is_active
      )
    loop
      current := public.save_staff_notice(
        hospital_a_id,
        (created ->> 'notice_id')::uuid,
        single.test_id,
        single.room_id,
        single.title_bn,
        single.title_en,
        single.message_bn,
        single.message_en,
        single.notice_type,
        (created ->> 'starts_at')::timestamptz
          - case when single.window_step in (1, 2) then interval '1 hour' else interval '0' end,
        (created ->> 'starts_at')::timestamptz
          + case single.window_step when 2 then interval '1 day' else interval '2 days' end,
        single.is_active,
        (current ->> 'revision')::bigint
      );

      expected_revision := expected_revision + 1;

      assert (current ->> 'revision')::integer = expected_revision,
        format('Changing only the %s must save a new revision.', single.field);

      assert current ->> 'title_bn' = btrim(single.title_bn)
        and current ->> 'title_en' = btrim(single.title_en)
        and current ->> 'message_bn' = btrim(single.message_bn)
        and current ->> 'message_en' = btrim(single.message_en),
        format('Changing the %s must save trimmed text.', single.field);
    end loop;

    assert current - 'revision' = saved - 'revision',
      'Restoring every field must return the notice to its earlier values.';

    begin
      perform public.save_staff_notice(
        hospital_a_id, (created ->> 'notice_id')::uuid, null, room_a_id,
        'এক্স-রে বন্ধ', 'X-ray closed', 'মেশিন মেরামত চলছে।', 'The machine is under repair.',
        'general', (saved ->> 'starts_at')::timestamptz, null, true, 0
      );
      raise exception 'FAIL: a stale revision was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'NOTICE_CHANGE_CONFLICT', 'A stale revision must conflict.';
    end;

    begin
      perform public.save_staff_notice(
        hospital_a_id, notice_b_id, null, null, 'নোটিশ', 'Notice', 'বার্তা', 'Message',
        'general', null, null, true, 1
      );
      raise exception 'FAIL: another hospital''s notice was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'NOTICE_NOT_FOUND', 'A notice from another hospital must not save.';
    end;

    begin
      perform public.save_staff_notice(
        hospital_a_id, null, test_b_id, null, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: another hospital''s test was linked.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'TEST_NOT_FOUND', 'A test from another hospital must be rejected.';
    end;

    begin
      perform public.save_staff_notice(
        hospital_a_id, null, null, room_b_id, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: another hospital''s room was linked.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'ROOM_NOT_FOUND', 'A room from another hospital must be rejected.';
    end;

    begin
      perform public.save_staff_notice(
        hospital_b_id, null, null, null, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: an unassigned hospital was saved.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Hospital A must not authorize Hospital B.';
    end;

    for invalid in
      select *
      from (
        values
          (' '::text, 'Title'::text, 'বার্তা'::text, 'Message'::text, 'general'::text,
           null::timestamptz, null::timestamptz, true, null::bigint),
          ('শিরোনাম', repeat('x', 241), 'বার্তা', 'Message', 'general', null, null, true, null),
          ('শিরোনাম', null, 'বার্তা', 'Message', 'general', null, null, true, null),
          ('শিরোনাম', 'Title', ' ', 'Message', 'general', null, null, true, null),
          ('শিরোনাম', 'Title', 'বার্তা', repeat('x', 3001), 'general', null, null, true, null),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', 'holiday', null, null, true, null),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', null, null, null, true, null),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', 'general', null, null, null, null),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', 'general', null, null, true, 0),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', 'general',
           '2030-01-02 00:00+00', '2030-01-02 00:00+00', true, null),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', 'general',
           '2030-01-02 00:00+00', '2030-01-01 00:00+00', true, null),
          ('শিরোনাম', 'Title', 'বার্তা', 'Message', 'general',
           null, '2020-01-01 00:00+00', true, null)
      ) as cases(
        title_bn, title_en, message_bn, message_en, notice_type,
        starts_at, ends_at, is_active, revision
      )
    loop
      begin
        perform public.save_staff_notice(
          hospital_a_id, null, null, null, invalid.title_bn, invalid.title_en,
          invalid.message_bn, invalid.message_en, invalid.notice_type,
          invalid.starts_at, invalid.ends_at, invalid.is_active, invalid.revision
        );
        raise exception 'FAIL: invalid notice % was accepted.', invalid;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_NOTICE_CHANGE',
            format('Invalid notice %s must be rejected.', invalid);
      end;
    end loop;

    begin
      perform public.save_staff_notice(
        hospital_a_id, (created ->> 'notice_id')::uuid, null, null, 'শিরোনাম', 'Title',
        'বার্তা', 'Message', 'general', null, null, true, null
      );
      raise exception 'FAIL: an update without a revision was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_NOTICE_CHANGE', 'Updates must include a revision.';
    end;

    scheduled := public.save_staff_notice(
      hospital_a_id, null, null, null, 'নতুন সময়', 'New hours', repeat('অ', 3000),
      repeat('x', 3000), 'schedule_change', now() + interval '7 days', null, true, null
    );

    expired := public.save_staff_notice(
      hospital_a_id, null, null, null, repeat('অ', 240), repeat('x', 240), 'পুরোনো', 'Old',
      'relocation', now() - interval '7 days', now() - interval '1 day', true, null
    );

    inactive := public.save_staff_notice(
      hospital_a_id, null, null, null, 'বন্ধ', 'Hidden', 'বার্তা', 'Message',
      'general', now() - interval '3 days', null, false, null
    );

    listing := public.get_staff_notices(hospital_a_id);

    assert listing ->> 'user_id' = test_user_id::text
      and listing ->> 'hospital_id' = hospital_a_id::text,
      'The listing must identify the caller and hospital.';

    assert listing -> 'notices' = jsonb_build_array(scheduled, current, inactive, expired),
      'Every notice must be listed, newest start first, with its saved fields.';

    execute 'reset role';
    execute 'set local role anon';

    assert (
      select array_agg(notice_id) from public.notices where hospital_id = hospital_a_id
    ) = array[(saved ->> 'notice_id')::uuid],
      'Patients must see only active notices inside their time window.';

    execute 'reset role';
    execute 'set local role authenticated';

    begin
      insert into public.notices (hospital_id, title_bn, title_en, message_bn, message_en)
      values (hospital_a_id, 'সরাসরি', 'Direct', 'বার্তা', 'Message');
      raise exception 'FAIL: a direct insert was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    begin
      delete from public.notices where hospital_id = hospital_a_id;
      raise exception 'FAIL: a direct delete was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.notice_audit_log
    where hospital_id = hospital_a_id;

    assert audit_count = 16,
      'Each change must be audited once and unchanged saves must not be audited.';

    assert exists (
      select 1 from sebapath_private.notice_audit_log
      where notice_id = (created ->> 'notice_id')::uuid
        and actor_user_id = test_user_id
        and previous_value is null
        and next_value = created
    ), 'A creation must be audited without a previous version.';

    assert exists (
      select 1 from sebapath_private.notice_audit_log
      where notice_id = (created ->> 'notice_id')::uuid
        and actor_user_id = test_user_id
        and previous_value = created
        and next_value = saved
    ), 'An update must be audited with both versions.';

    assert (select revision from public.notices where notice_id = notice_b_id) = 1,
      'Hospital B notices must be untouched.';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_notices(hospital_a_id);
      raise exception 'FAIL: a revoked admin listed notices.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Revocation must stop listing.';
    end;

    begin
      perform public.save_staff_notice(
        hospital_a_id, null, null, null, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: a revoked admin saved a notice.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Revocation must stop saving.';
    end;

    execute 'reset role';

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (test_user_id, true, 0);

    execute 'set local role authenticated';

    assert (
      select array_agg(notice.value ->> 'notice_id')
      from jsonb_array_elements(public.get_staff_notices(hospital_b_id) -> 'notices') as notice
    ) = array[notice_b_id::text],
      'A super admin must list only the requested hospital''s notices.';

    begin
      perform public.get_staff_notices(null);
      raise exception 'FAIL: a null hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID', 'A null hospital must be rejected.';
    end;

    begin
      perform public.get_staff_notices(missing_hospital_id);
      raise exception 'FAIL: a missing hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    begin
      perform public.save_staff_notice(
        missing_hospital_id, null, null, null, 'শিরোনাম', 'Title', 'বার্তা', 'Message',
        'general', null, null, true, null
      );
      raise exception 'FAIL: a missing hospital was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'NOTICES_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'NOTICES_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The original database role must be restored.';

  assert not exists (select 1 from auth.users where id = test_user_id),
    'The test account must have been rolled back.';

  assert not exists (
    select 1 from public.notices where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The test notices must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.notice_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The audit records must have been rolled back.';

  raise notice
    'PASS: notice revisions, saves, server start time, listing, patient visibility, MFA, isolation, conflicts, validation, audit and cleanup';
end;
$test$;
