do $test$
declare
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  room_a_id uuid := gen_random_uuid();
  room_b_id uuid := gen_random_uuid();
  submitted_id uuid;
  saved record;
  signature text := 'public.submit_broker_report(uuid,text,uuid,text)';
  invalid record;
  role_name text;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert to_regprocedure('public.submit_broker_report(uuid,text,uuid)') is null,
    'The submission function without a place must be removed.';

  assert has_function_privilege('service_role', signature, 'EXECUTE'),
    'The server must be able to submit reports.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(role_name, signature, 'EXECUTE'),
      format('%s must not submit reports directly.', role_name);
  end loop;

  begin
    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_active)
    values
      (hospital_a_id, 'places-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Places A', true),
      (hospital_b_id, 'places-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Places B', true);

    insert into public.rooms (
      room_id, hospital_id, slug, name_bn, name_en,
      building_name_bn, building_name_en, floor_number,
      floor_label_bn, floor_label_en, room_number
    )
    values
      (
        room_a_id, hospital_a_id, 'x-ray', 'এক্স-রে', 'X-ray',
        'মূল ভবন', 'Main Building', 0, 'নিচতলা', 'Ground Floor', '12'
      ),
      (
        room_b_id, hospital_b_id, 'x-ray', 'এক্স-রে', 'X-ray',
        'মূল ভবন', 'Main Building', 0, 'নিচতলা', 'Ground Floor', '12'
      );

    submitted_id := public.submit_broker_report(hospital_a_id, 'overcharging', null, 'pharmacy');

    select report.room_id, report.place into saved
    from public.broker_reports as report
    where report.report_id = submitted_id;

    assert saved.room_id is null and saved.place = 'pharmacy',
      'A report must store the chosen place.';

    submitted_id := public.submit_broker_report(hospital_a_id, 'overcharging', room_a_id);

    select report.room_id, report.place into saved
    from public.broker_reports as report
    where report.report_id = submitted_id;

    assert saved.room_id = room_a_id and saved.place is null,
      'A report must store the chosen room without a place.';

    submitted_id := public.submit_broker_report(hospital_a_id, 'overcharging', null, null);

    select report.room_id, report.place into saved
    from public.broker_reports as report
    where report.report_id = submitted_id;

    assert saved.room_id is null and saved.place is null,
      'A report may leave the location unspecified.';

    for invalid in
      select * from (values
        ('a room and a place', room_a_id, 'pharmacy'),
        ('an unknown place', null::uuid, 'canteen'),
        ('an empty place', null::uuid, ''),
        ('a place with different case', null::uuid, 'Pharmacy')
      ) as cases (name, room, place)
    loop
      begin
        perform public.submit_broker_report(hospital_a_id, 'overcharging', invalid.room, invalid.place);
        raise exception 'FAIL: % was accepted.', invalid.name;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_REPORT_LOCATION',
            format('%s must be rejected as an invalid location.', invalid.name);
      end;
    end loop;

    begin
      perform public.submit_broker_report(hospital_a_id, 'overcharging', room_b_id, null);
      raise exception 'FAIL: another hospital''s room was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'REPORT_ROOM_UNAVAILABLE',
          'Another hospital''s room must be rejected.';
    end;

    begin
      insert into public.broker_reports (hospital_id, room_id, place, category)
      values (hospital_a_id, room_a_id, 'pharmacy', 'overcharging');
      raise exception 'FAIL: a stored report kept a room and a place.';
    exception
      when check_violation then
        assert sqlerrm like '%broker_reports_single_location%',
          'A stored report must not have a room and a place.';
    end;

    begin
      insert into public.broker_reports (hospital_id, place, category)
      values (hospital_a_id, 'canteen', 'overcharging');
      raise exception 'FAIL: a stored report kept an unknown place.';
    exception
      when check_violation then
        assert sqlerrm like '%broker_reports_place_valid%',
          'A stored report must use a known place.';
    end;

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_REPORT_PLACE_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_REPORT_PLACE_TEST_FIXTURES' then
        raise;
      end if;
  end;

  assert completed, 'The report place test did not reach its end.';

  assert not exists (
    select 1 from public.hospitals where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'Test hospitals were not rolled back.';

  raise notice 'PASS: broker report place checks';
end;
$test$;
