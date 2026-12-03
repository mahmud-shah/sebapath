do $test$
declare
  admin_id uuid := gen_random_uuid();
  super_admin_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  room_id uuid := gen_random_uuid();
  report_1 uuid := '96000000-0000-4000-8000-0000000000a1';
  report_2 uuid := '96000000-0000-4000-8000-0000000000a2';
  report_3 uuid := '96000000-0000-4000-8000-0000000000a3';
  report_4 uuid := '96000000-0000-4000-8000-0000000000a4';
  report_b uuid := '96000000-0000-4000-8000-0000000000b1';
  submitted_id uuid;
  base_time timestamptz := '2026-11-20 10:00+06';
  result jsonb;
  page jsonb;
  saved jsonb;
  audit_count integer;
  denied boolean;
  invalid record;
  list_signature text :=
    'public.get_staff_broker_reports(uuid,text,timestamptz,uuid,integer)';
  save_signature text := 'public.set_staff_broker_report_status(uuid,uuid,text,bigint)';
  role_name text;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert has_function_privilege('authenticated', list_signature, 'EXECUTE')
    and has_function_privilege('authenticated', save_signature, 'EXECUTE'),
    'Authenticated callers must reach the authorization checks.';

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(role_name, list_signature, 'EXECUTE')
      and not has_function_privilege(role_name, save_signature, 'EXECUTE'),
      format('%s must not call the staff report functions.', role_name);
  end loop;

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(role_name, 'sebapath_private.set_broker_report_revision()', 'EXECUTE'),
      format('%s must not execute the report revision trigger.', role_name);

    assert not has_any_column_privilege(role_name, 'public.broker_reports', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.broker_reports', 'UPDATE')
      and not has_table_privilege(role_name, 'public.broker_reports', 'DELETE')
      and not has_table_privilege(role_name, 'public.broker_reports', 'TRUNCATE'),
      format('%s must not write reports directly.', role_name);
  end loop;

  assert not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'broker_reports'
      and cmd = 'UPDATE'
  ), 'The direct report update policy must be removed.';

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values
      (admin_id, 'reports-admin-' || admin_id::text || '@example.invalid', now(), false),
      (super_admin_id, 'reports-super-' || super_admin_id::text || '@example.invalid', now(), false);

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (super_admin_id, true, 0);

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'reports-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Reports A', true, true),
      (hospital_b_id, 'reports-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Reports B', true, true);

    insert into public.rooms (
      room_id, hospital_id, slug, name_bn, name_en,
      building_name_bn, building_name_en, floor_number,
      floor_label_bn, floor_label_en, room_number
    )
    values (
      room_id, hospital_a_id, 'cash-counter', 'ক্যাশ কাউন্টার', 'Cash counter',
      'মূল ভবন', 'Main Building', 0, 'নিচতলা', 'Ground Floor', '12'
    );

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, admin_id, true, 0);

    insert into public.broker_reports (report_id, hospital_id, room_id, place, category, status, created_at, revision)
    values
      (report_1, hospital_a_id, room_id, null, 'overcharging', 'new', base_time, 9),
      (report_2, hospital_a_id, null, 'ticket_counter', 'broker_solicitation', 'reviewed', base_time + interval '1 hour', 0),
      (report_3, hospital_a_id, null, null, 'unofficial_payment', 'new', base_time + interval '2 hours', 0),
      (report_4, hospital_a_id, null, null, 'overcharging', 'new', base_time + interval '2 hours', 0),
      (report_b, hospital_b_id, null, null, 'overcharging', 'new', base_time, 0);

    assert (select bool_and(revision = 0) from public.broker_reports
      where report_id in (report_1, report_2, report_3, report_4, report_b)),
      'New reports must start at revision 0 whatever is supplied.';

    submitted_id := public.submit_broker_report(hospital_a_id, 'overcharging', null);

    assert (select revision = 0 and status = 'new' from public.broker_reports
      where report_id = submitted_id),
      'A submitted report must start new at revision 0.';

    delete from public.broker_reports where report_id = submitted_id;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', admin_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_broker_reports(hospital_a_id, null, null, null, 20);
      raise exception 'FAIL: an aal1 listing was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Listing must require MFA.';
    end;

    begin
      perform public.set_staff_broker_report_status(hospital_a_id, report_1, 'reviewed', 0);
      raise exception 'FAIL: an aal1 status change was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Status changes must require MFA.';
    end;

    execute 'reset role';

    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', admin_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    result := public.get_staff_broker_reports(hospital_a_id, null, null, null, 20);

    assert result - 'reports' = jsonb_build_object(
      'user_id', admin_id,
      'hospital_id', hospital_a_id,
      'has_more', false,
      'counts', jsonb_build_object('new', 3, 'reviewed', 1, 'closed', 0)
    ), 'The listing must name the caller and count each status.';

    assert (
      select array_agg(value ->> 'report_id' order by ordinality)
      from jsonb_array_elements(result -> 'reports') with ordinality
    ) = array[report_4::text, report_3::text, report_2::text, report_1::text],
      'Reports must be newest first, with the report ID breaking ties.';

    assert result -> 'reports' -> 3 = jsonb_build_object(
      'report_id', report_1,
      'room_id', room_id,
      'room_name_bn', 'ক্যাশ কাউন্টার',
      'room_name_en', 'Cash counter',
      'room_number', '12',
      'place', null,
      'category', 'overcharging',
      'status', 'new',
      'created_at', base_time,
      'revision', 0
    ), 'A report must carry its room and every listed field.';

    assert result -> 'reports' -> 2 -> 'room_id' = 'null'::jsonb
      and result -> 'reports' -> 2 -> 'room_name_en' = 'null'::jsonb,
      'A report without a room must list null room fields.';

    assert result -> 'reports' -> 2 ->> 'place' = 'ticket_counter',
      'A report must carry its place.';

    result := public.get_staff_broker_reports(hospital_a_id, 'new', null, null, 20);

    assert jsonb_array_length(result -> 'reports') = 3
      and not exists (
        select 1 from jsonb_array_elements(result -> 'reports')
        where value ->> 'status' <> 'new'
      )
      and result -> 'counts' ->> 'reviewed' = '1',
      'A status filter must limit the page but not the counts.';

    page := public.get_staff_broker_reports(hospital_a_id, null, null, null, 2);

    assert jsonb_array_length(page -> 'reports') = 2
      and (page ->> 'has_more')::boolean
      and page -> 'reports' -> 1 ->> 'report_id' = report_3::text,
      'A full page must report that more reports exist.';

    page := public.get_staff_broker_reports(
      hospital_a_id,
      null,
      (page -> 'reports' -> 1 ->> 'created_at')::timestamptz,
      (page -> 'reports' -> 1 ->> 'report_id')::uuid,
      2
    );

    assert jsonb_array_length(page -> 'reports') = 2
      and not (page ->> 'has_more')::boolean
      and page -> 'reports' -> 0 ->> 'report_id' = report_2::text
      and page -> 'reports' -> 1 ->> 'report_id' = report_1::text,
      'The next page must continue exactly after the cursor.';

    page := public.get_staff_broker_reports(hospital_a_id, null, null, null, 1);

    assert page -> 'reports' -> 0 ->> 'report_id' = report_4::text,
      'A page boundary between reports with the same time must use the report ID.';

    page := public.get_staff_broker_reports(hospital_a_id, 'new', null, null, 1);

    assert page -> 'reports' -> 0 ->> 'report_id' = report_4::text,
      'A filtered page boundary must also use the report ID.';

    page := public.get_staff_broker_reports(
      hospital_a_id, 'new', base_time + interval '2 hours', report_4, 1
    );

    assert page -> 'reports' -> 0 ->> 'report_id' = report_3::text
      and (page ->> 'has_more')::boolean,
      'A cursor must break ties between reports with the same time.';

    for invalid in
      select *
      from (
        values
          ('open'::text, null::timestamptz, null::uuid, 20),
          ('NEW', null, null, 20),
          (null, base_time, null, 20),
          (null, null, report_1, 20),
          (null, null, null, 0),
          (null, null, null, 101),
          (null, null, null, null)
      ) as cases(status, before_at, before_id, page_limit)
    loop
      begin
        perform public.get_staff_broker_reports(
          hospital_a_id, invalid.status, invalid.before_at, invalid.before_id, invalid.page_limit
        );
        raise exception 'FAIL: invalid query % was accepted.', invalid;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_REPORT_QUERY',
            format('Invalid query %s must be rejected.', invalid);
      end;
    end loop;

    result := public.get_staff_broker_reports(hospital_a_id, null, null, null, 100);

    assert jsonb_array_length(result -> 'reports') = 4,
      'A page of 100 must be accepted.';

    begin
      perform public.get_staff_broker_reports(null, null, null, null, 20);
      raise exception 'FAIL: a null hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID', 'A null hospital must be rejected.';
    end;

    begin
      perform public.get_staff_broker_reports(hospital_b_id, null, null, null, 20);
      raise exception 'FAIL: another hospital''s reports were listed.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Other hospitals must stay hidden.';
    end;

    for invalid in
      select *
      from (
        values
          (null::uuid, 'reviewed'::text, 0::bigint),
          (report_1, null, 0),
          (report_1, 'open', 0),
          (report_1, 'reviewed', null),
          (report_1, 'reviewed', -1),
          (report_1, 'reviewed', 9007199254740992)
      ) as cases(report, next_status, revision)
    loop
      begin
        perform public.set_staff_broker_report_status(
          hospital_a_id, invalid.report, invalid.next_status, invalid.revision
        );
        raise exception 'FAIL: invalid change % was accepted.', invalid;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_REPORT_CHANGE',
            format('Invalid change %s must be rejected.', invalid);
      end;
    end loop;

    begin
      perform public.set_staff_broker_report_status(null, report_1, 'reviewed', 0);
      raise exception 'FAIL: a change without a hospital was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_REPORT_CHANGE', 'A change must name its hospital.';
    end;

    begin
      perform public.set_staff_broker_report_status(hospital_b_id, report_b, 'reviewed', 0);
      raise exception 'FAIL: another hospital''s report was changed.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Other hospitals must be refused.';
    end;

    begin
      perform public.set_staff_broker_report_status(hospital_a_id, report_b, 'reviewed', 0);
      raise exception 'FAIL: a report was changed through the wrong hospital.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'REPORT_NOT_FOUND', 'A report must belong to the named hospital.';
    end;

    saved := public.set_staff_broker_report_status(hospital_a_id, report_1, 'new', 0);

    assert saved = jsonb_build_object(
      'report_id', report_1, 'hospital_id', hospital_a_id, 'status', 'new', 'revision', 0
    ), 'An unchanged status must return the stored report.';

    saved := public.set_staff_broker_report_status(hospital_a_id, report_1, 'reviewed', 0);

    assert saved = jsonb_build_object(
      'report_id', report_1, 'hospital_id', hospital_a_id, 'status', 'reviewed', 'revision', 1
    ), 'A status change must save and add a revision.';

    begin
      perform public.set_staff_broker_report_status(hospital_a_id, report_1, 'closed', 0);
      raise exception 'FAIL: a stale change was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'REPORT_CHANGE_CONFLICT', 'A stale change must conflict.';
    end;

    saved := public.set_staff_broker_report_status(hospital_a_id, report_1, 'new', 1);

    assert saved ->> 'status' = 'new' and (saved ->> 'revision')::bigint = 2,
      'A closed or reviewed report must be able to reopen.';

    begin
      update public.broker_reports set status = 'closed' where report_id = report_2;
      raise exception 'FAIL: a direct status update was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.broker_report_audit_log
    where report_id = report_1;

    assert audit_count = 2, 'Only real status changes may be audited.';

    assert (
      select previous_status = 'new' and next_status = 'reviewed'
        and previous_revision = 0 and next_revision = 1
        and actor_user_id = admin_id and hospital_id = hospital_a_id
      from sebapath_private.broker_report_audit_log
      where report_id = report_1 and next_revision = 1
    ), 'The audit record must keep the transition and its author.';

    alter table public.broker_reports disable trigger broker_reports_set_revision;

    update public.broker_reports set revision = 9007199254740991 where report_id = report_3;

    alter table public.broker_reports enable trigger broker_reports_set_revision;

    execute 'set local role authenticated';

    begin
      perform public.set_staff_broker_report_status(
        hospital_a_id, report_3, 'reviewed', 9007199254740991
      );
      raise exception 'FAIL: a change past the revision limit was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'REPORT_REVISION_LIMIT', 'The revision limit must be enforced.';
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', super_admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    result := public.get_staff_broker_reports(hospital_b_id, null, null, null, 20);

    assert jsonb_array_length(result -> 'reports') = 1
      and result ->> 'user_id' = super_admin_id::text,
      'A super admin must see every hospital''s reports.';

    saved := public.set_staff_broker_report_status(hospital_b_id, report_b, 'closed', 0);

    assert saved ->> 'status' = 'closed', 'A super admin must change any hospital''s reports.';

    begin
      perform public.get_staff_broker_reports(missing_hospital_id, null, null, null, 20);
      raise exception 'FAIL: a missing hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    execute 'reset role';

    update public.hospital_admins
    set is_active = false, revision = 1
    where hospital_id = hospital_a_id and user_id = admin_id;

    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', admin_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    denied := false;

    begin
      perform public.set_staff_broker_report_status(hospital_a_id, report_2, 'closed', 0);
    exception
      when insufficient_privilege then
        denied := sqlerrm = 'HOSPITAL_ACCESS_REQUIRED';
    end;

    assert denied, 'A revoked admin must not change reports.';

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_BROKER_REPORT_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_BROKER_REPORT_TEST_FIXTURES' then
        raise;
      end if;
  end;

  assert completed, 'The report test did not reach its end.';
  assert current_user = 'postgres', 'The test role must be restored.';

  assert not exists (
    select 1 from public.broker_reports
    where report_id in (report_1, report_2, report_3, report_4, report_b)
  ), 'Test reports were not rolled back.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'Test hospitals were not rolled back.';

  raise notice 'PASS: staff broker report checks';
end;
$test$;
