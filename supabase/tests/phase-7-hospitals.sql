do $test$
declare
  super_admin_id uuid := gen_random_uuid();
  hospital_admin_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  created jsonb;
  saved jsonb;
  unchanged jsonb;
  fetched jsonb;
  created_id uuid;
  first_verified_at timestamptz;
  audit_count integer;
  completed boolean := false;
  save_signature text :=
    'public.save_staff_hospital(uuid,text,text,text,text,boolean,numeric,numeric,text,timestamptz,boolean,boolean,bigint)';
  get_signature text := 'public.get_staff_hospital(uuid)';
  role_name text;
  invalid record;
  single record;
  current jsonb;
  expected_revision bigint;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(role_name, save_signature, 'execute'),
      format('%s must not save hospitals.', role_name);
    assert not has_function_privilege(role_name, get_signature, 'execute'),
      format('%s must not read staff hospital details.', role_name);
  end loop;

  assert has_function_privilege('authenticated', save_signature, 'execute')
    and has_function_privilege('authenticated', get_signature, 'execute'),
    'Authenticated users must be able to call the hospital functions.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(role_name, 'sebapath_private.set_hospital_revision()', 'execute')
      and not has_function_privilege(
        role_name, 'sebapath_private.hospital_value(public.hospitals)', 'execute'
      ),
      format('%s must not execute the private hospital functions.', role_name);

    assert not has_any_column_privilege(role_name, 'public.hospitals', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.hospitals', 'UPDATE')
      and not has_table_privilege(role_name, 'public.hospitals', 'DELETE')
      and not has_table_privilege(role_name, 'public.hospitals', 'TRUNCATE'),
      format('%s must not write hospitals directly.', role_name);
  end loop;

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values
      (super_admin_id, 'hospitals-super-' || super_admin_id::text || '@example.invalid', now(), false),
      (hospital_admin_id, 'hospitals-admin-' || hospital_admin_id::text || '@example.invalid', now(), false);

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (super_admin_id, true, 0);

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active, revision)
    values
      (hospital_a_id, 'hospitals-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Hospital A', true, true, 41),
      (hospital_b_id, 'hospitals-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Hospital B', true, false, 0);

    assert (select revision from public.hospitals where hospital_id = hospital_a_id) = 0,
      'New hospitals must start at revision 0 whatever is supplied.';

    update public.hospitals set name_en = 'Hospital A', revision = 99
    where hospital_id = hospital_a_id;

    assert (select revision from public.hospitals where hospital_id = hospital_a_id) = 1,
      'Every update must add exactly one revision.';

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, hospital_admin_id, true, 0);

    perform set_config('request.jwt.claim.sub', super_admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.save_staff_hospital(
        null, 'mfa-check', 'হাসপাতাল', 'Hospital', null, false,
        null, null, null, null, true, false, null
      );
      raise exception 'FAIL: an aal1 save was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Saving must require MFA.';
    end;

    begin
      perform public.get_staff_hospital(hospital_a_id);
      raise exception 'FAIL: an aal1 read was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Reading must require MFA.';
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', hospital_admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', hospital_admin_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.save_staff_hospital(
        null, 'admin-create', 'হাসপাতাল', 'Hospital', null, false,
        null, null, null, null, true, false, null
      );
      raise exception 'FAIL: a hospital admin created a hospital.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may create hospitals.';
    end;

    begin
      perform public.save_staff_hospital(
        null, 'X', ' ', 'Hospital', null, true,
        null, null, null, null, true, false, 5
      );
      raise exception 'FAIL: a hospital admin reached input validation.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED',
          'The role check must come before input validation.';
    end;

    begin
      perform public.save_staff_hospital(
        hospital_a_id, 'hospital-a-renamed', 'হাসপাতাল ক', 'Hospital A', null, false,
        null, null, null, null, false, true, 1
      );
      raise exception 'FAIL: a hospital admin edited their hospital record.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Only a super admin may edit hospitals.';
    end;

    fetched := public.get_staff_hospital(hospital_a_id);

    assert fetched ->> 'user_id' = hospital_admin_id::text
      and fetched -> 'hospital' ->> 'hospital_id' = hospital_a_id::text
      and (fetched -> 'hospital' ->> 'revision')::bigint = 1,
      'A hospital admin must be able to read their own hospital.';

    begin
      perform public.get_staff_hospital(hospital_b_id);
      raise exception 'FAIL: a hospital admin read another hospital.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Other hospitals must stay hidden.';
    end;

    execute 'reset role';

    perform set_config('request.jwt.claim.sub', super_admin_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', super_admin_id, 'aal', 'aal2')::text,
      true
    );

    execute 'set local role authenticated';

    fetched := public.get_staff_hospital(hospital_b_id);

    assert fetched = jsonb_build_object(
      'user_id', super_admin_id,
      'hospital', jsonb_build_object(
        'hospital_id', hospital_b_id,
        'slug', 'hospitals-b-' || hospital_b_id::text,
        'name_bn', 'হাসপাতাল খ',
        'name_en', 'Hospital B',
        'helpline', null,
        'helpline_verified_at', null,
        'map_latitude', null,
        'map_longitude', null,
        'map_target_type', null,
        'map_verified_at', null,
        'is_demo', true,
        'is_active', false,
        'revision', 0
      )
    ), 'A super admin must read every field of any hospital, including inactive ones.';

    begin
      perform public.get_staff_hospital(null);
      raise exception 'FAIL: a null hospital read was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_ID', 'A null hospital must be rejected.';
    end;

    begin
      perform public.get_staff_hospital(missing_hospital_id);
      raise exception 'FAIL: a missing hospital read was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    for invalid in
      select *
      from (
        values
          ('x'::text, 'হাসপাতাল'::text, 'Hospital'::text, null::text, false,
           null::numeric, null::numeric, null::text, null::timestamptz, true, false, null::bigint),
          ('Upper-Case', 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, true, false, null),
          ('trailing-', 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, true, false, null),
          (repeat('a', 81), 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, true, false, null),
          (null, 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, true, false, null),
          ('new-hospital', ' ', 'Hospital', null, false, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', repeat('x', 201), null, false, null, null, null, null, true, false, null),
          ('new-hospital', null, 'Hospital', null, false, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', ' ', true, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', repeat('1', 41), true, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, true, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', '16263', false, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, null, null, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false, 23.7, null, null, null, true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false,
           23.7, null, 'hospital', '2026-01-01 00:00+00', true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false,
           23.7, 90.4, 'building', '2026-01-01 00:00+00', true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false,
           91, 90.4, 'hospital', '2026-01-01 00:00+00', true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false,
           23.7, 181, 'hospital', '2026-01-01 00:00+00', true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false,
           23.1234567, 90.4, 'hospital', '2026-01-01 00:00+00', true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false,
           23.7, 90.4, 'hospital', 'infinity', true, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, null, false, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, true, null, null),
          ('new-hospital', 'হাসপাতাল', 'Hospital', null, false, null, null, null, null, true, false, 0)
      ) as cases(
        slug, name_bn, name_en, helpline, helpline_verified,
        map_latitude, map_longitude, map_target_type, map_verified_at,
        is_demo, is_active, revision
      )
    loop
      begin
        perform public.save_staff_hospital(
          null, invalid.slug, invalid.name_bn, invalid.name_en,
          invalid.helpline, invalid.helpline_verified,
          invalid.map_latitude, invalid.map_longitude,
          invalid.map_target_type, invalid.map_verified_at,
          invalid.is_demo, invalid.is_active, invalid.revision
        );
        raise exception 'FAIL: invalid hospital % was accepted.', invalid;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_HOSPITAL_CHANGE',
            format('Invalid hospital %s must be rejected.', invalid);
      end;
    end loop;

    created := public.save_staff_hospital(
      null, 'sylhet-mag-osmani', '  সিলেট এমএজি ওসমানী  ', ' Sylhet MAG Osmani ',
      ' 16263 ', true, 24.900345, 91.865234, 'entrance', '2026-01-01 00:00+00',
      false, false, null
    );

    created_id := (created ->> 'hospital_id')::uuid;
    first_verified_at := (created ->> 'helpline_verified_at')::timestamptz;

    assert created - 'hospital_id' - 'helpline_verified_at' = jsonb_build_object(
      'slug', 'sylhet-mag-osmani',
      'name_bn', 'সিলেট এমএজি ওসমানী',
      'name_en', 'Sylhet MAG Osmani',
      'helpline', '16263',
      'map_latitude', 24.900345,
      'map_longitude', 91.865234,
      'map_target_type', 'entrance',
      'map_verified_at', '2026-01-01 00:00+00'::timestamptz,
      'is_demo', false,
      'is_active', false,
      'revision', 0
    ), 'A created hospital must be trimmed and returned in full.';

    assert first_verified_at is not null and first_verified_at <= clock_timestamp(),
      'A verified helpline must be stamped by the server.';

    execute 'reset role';

    assert (
      select previous_value is null
        and next_value = created
        and actor_user_id = super_admin_id
      from sebapath_private.hospital_audit_log
      where hospital_id = created_id
    ), 'Creating a hospital must be audited.';

    execute 'set local role authenticated';

    begin
      perform public.save_staff_hospital(
        null, 'sylhet-mag-osmani', 'অন্য', 'Other', null, false,
        null, null, null, null, true, false, null
      );
      raise exception 'FAIL: a duplicate slug was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'HOSPITAL_SLUG_CONFLICT', 'Hospital slugs must be unique.';
    end;

    unchanged := public.save_staff_hospital(
      created_id, 'sylhet-mag-osmani', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani',
      '16263', false, 24.900345, 91.865234, 'entrance', '2026-01-01 00:00+00',
      false, false, 0
    );

    assert unchanged = created, 'An unchanged save must return the stored hospital.';

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.hospital_audit_log
    where hospital_id = created_id;

    assert audit_count = 1, 'An unchanged save must not be audited.';

    execute 'set local role authenticated';

    saved := public.save_staff_hospital(
      created_id, 'sylhet-mag-osmani', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
      '16263', false, 24.900345, 91.865234, 'entrance', '2026-01-01 00:00+00',
      false, true, 0
    );

    assert (saved ->> 'revision')::bigint = 1
      and saved ->> 'name_en' = 'Sylhet MAG Osmani Hospital'
      and (saved ->> 'is_active')::boolean
      and (saved ->> 'helpline_verified_at')::timestamptz = first_verified_at,
      'An unchanged helpline must keep its verification date.';

    begin
      perform public.save_staff_hospital(
        created_id, 'sylhet-mag-osmani', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
        '09610', false, 24.900345, 91.865234, 'entrance', '2026-01-01 00:00+00',
        false, true, 1
      );
      raise exception 'FAIL: an unverified helpline change was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_CHANGE',
          'A changed helpline must be verified.';
    end;

    begin
      perform public.save_staff_hospital(
        created_id, 'sylhet-mag-osmani', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
        '16263', false, 24.900345, 91.865234, 'entrance', '2026-01-01 00:00+00',
        false, false, 0
      );
      raise exception 'FAIL: a stale save was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'HOSPITAL_CHANGE_CONFLICT', 'A stale save must conflict.';
    end;

    begin
      perform public.save_staff_hospital(
        missing_hospital_id, 'missing-hospital', 'হাসপাতাল', 'Hospital', null, false,
        null, null, null, null, true, false, 0
      );
      raise exception 'FAIL: a missing hospital was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'Saving a missing hospital must fail.';
    end;

    begin
      perform public.save_staff_hospital(
        created_id, 'sylhet-mag-osmani', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
        '16263', false, 24.900345, 91.865234, 'entrance', '2026-01-01 00:00+00',
        false, true, null
      );
      raise exception 'FAIL: an edit without a revision was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_HOSPITAL_CHANGE', 'An edit must name its revision.';
    end;

    saved := public.save_staff_hospital(
      created_id, 'sylhet-mag-osmani-hospital', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
      '09610', true, null, null, null, null,
      true, true, 1
    );

    assert (saved ->> 'revision')::bigint = 2
      and saved ->> 'slug' = 'sylhet-mag-osmani-hospital'
      and saved ->> 'helpline' = '09610'
      and (saved ->> 'helpline_verified_at')::timestamptz >= first_verified_at
      and saved -> 'map_latitude' = 'null'::jsonb
      and saved -> 'map_verified_at' = 'null'::jsonb
      and (saved ->> 'is_demo')::boolean,
      'A verified helpline change and a cleared map destination must be saved.';

    saved := public.save_staff_hospital(
      created_id, 'sylhet-mag-osmani-hospital', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
      null, false, null, null, null, null,
      true, true, 2
    );

    assert (saved ->> 'revision')::bigint = 3
      and saved -> 'helpline' = 'null'::jsonb
      and saved -> 'helpline_verified_at' = 'null'::jsonb,
      'Removing a helpline must clear its verification date.';

    current := saved;
    expected_revision := 3;

    for single in
      select *
      from (
        values
          ('slug', 'sylhet-osmani', 'সিলেট এমএজি ওসমানী', 'Sylhet MAG Osmani Hospital',
           null::text, false, null::numeric, null::numeric, null::text, null::timestamptz,
           true, true),
          ('Bangla name', 'sylhet-osmani', ' সিলেট ওসমানী হাসপাতাল ', 'Sylhet MAG Osmani Hospital',
           null, false, null, null, null, null, true, true),
          ('English name', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', ' Sylhet Osmani ',
           null, false, null, null, null, null, true, true),
          ('helpline', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', true, null, null, null, null, true, true),
          ('helpline verification', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', true, null, null, null, null, true, true),
          ('map destination', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.9, 91.8, 'hospital', '2026-01-01 00:00+00', true, true),
          ('latitude', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.91, 91.8, 'hospital', '2026-01-01 00:00+00', true, true),
          ('longitude', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.91, 91.81, 'hospital', '2026-01-01 00:00+00', true, true),
          ('map target', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.91, 91.81, 'entrance', '2026-01-01 00:00+00', true, true),
          ('map verification', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.91, 91.81, 'entrance', '2026-02-01 00:00+00', true, true),
          ('demo flag', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.91, 91.81, 'entrance', '2026-02-01 00:00+00', false, true),
          ('visibility', 'sylhet-osmani', 'সিলেট ওসমানী হাসপাতাল', 'Sylhet Osmani',
           '16263', false, 24.91, 91.81, 'entrance', '2026-02-01 00:00+00', false, false)
      ) as cases(
        field, slug, name_bn, name_en, helpline, helpline_verified,
        map_latitude, map_longitude, map_target_type, map_verified_at,
        is_demo, is_active
      )
    loop
      saved := public.save_staff_hospital(
        created_id, single.slug, single.name_bn, single.name_en,
        single.helpline, single.helpline_verified,
        single.map_latitude, single.map_longitude,
        single.map_target_type, single.map_verified_at,
        single.is_demo, single.is_active, expected_revision
      );

      expected_revision := expected_revision + 1;

      assert (saved ->> 'revision')::bigint = expected_revision,
        format('Changing only the %s must save a new revision.', single.field);

      assert saved ->> 'name_bn' = btrim(single.name_bn)
        and saved ->> 'name_en' = btrim(single.name_en)
        and saved ->> 'slug' = single.slug
        and saved -> 'helpline' = coalesce(to_jsonb(single.helpline), 'null'::jsonb)
        and saved -> 'map_latitude' = coalesce(to_jsonb(single.map_latitude), 'null'::jsonb)
        and saved -> 'map_longitude' = coalesce(to_jsonb(single.map_longitude), 'null'::jsonb)
        and saved -> 'map_target_type' = coalesce(to_jsonb(single.map_target_type), 'null'::jsonb)
        and saved -> 'map_verified_at' = coalesce(to_jsonb(single.map_verified_at), 'null'::jsonb)
        and (saved ->> 'is_demo')::boolean = single.is_demo
        and (saved ->> 'is_active')::boolean = single.is_active,
        format('Changing the %s must save the requested values.', single.field);

      assert single.helpline_verified
        or saved -> 'helpline_verified_at' = current -> 'helpline_verified_at',
        format('Changing the %s must keep the helpline verification.', single.field);

      assert not single.helpline_verified
        or (saved ->> 'helpline_verified_at')::timestamptz
          > coalesce((current ->> 'helpline_verified_at')::timestamptz, '-infinity'),
        format('Verifying the helpline in the %s step must refresh its date.', single.field);

      current := saved;
    end loop;

    saved := public.save_staff_hospital(
      hospital_a_id, 'hospitals-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Hospital A', null, false,
      null, null, null, null, true, false, 1
    );

    assert (saved ->> 'revision')::bigint = 2 and not (saved ->> 'is_active')::boolean,
      'A super admin must be able to edit any hospital.';

    execute 'reset role';

    assert (
      select (previous_value ->> 'revision')::bigint = 1
        and (previous_value ->> 'is_active')::boolean
        and next_value = saved
      from sebapath_private.hospital_audit_log
      where hospital_id = hospital_a_id
    ), 'The audit log must keep the previous and next hospital values.';

    select count(*) into audit_count
    from sebapath_private.hospital_audit_log
    where hospital_id = created_id;

    assert audit_count = 16, 'Every saved hospital change must be audited.';

    alter table public.hospitals disable trigger hospitals_set_revision;

    update public.hospitals set revision = 9007199254740991
    where hospital_id = hospital_b_id;

    alter table public.hospitals enable trigger hospitals_set_revision;

    execute 'set local role authenticated';

    begin
      perform public.save_staff_hospital(
        hospital_b_id, 'hospitals-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Hospital B', null, false,
        null, null, null, null, true, true, 9007199254740991
      );
      raise exception 'FAIL: a save past the revision limit was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_REVISION_LIMIT', 'The revision limit must be enforced.';
    end;

    execute 'reset role';

    update sebapath_private.super_admins
    set is_active = false, revision = 1
    where user_id = super_admin_id;

    execute 'set local role authenticated';

    begin
      perform public.save_staff_hospital(
        null, 'revoked-create', 'হাসপাতাল', 'Hospital', null, false,
        null, null, null, null, true, false, null
      );
      raise exception 'FAIL: a revoked super admin created a hospital.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'SUPER_ADMIN_REQUIRED', 'Revoked super admins must be rejected.';
    end;

    execute 'reset role';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'ROLLBACK_HOSPITAL_TEST_FIXTURES';
  exception
    when sqlstate 'ZX001' then
      if sqlerrm <> 'ROLLBACK_HOSPITAL_TEST_FIXTURES' then
        raise;
      end if;
  end;

  assert completed, 'The hospital test did not reach its end.';
  assert current_user = 'postgres', 'The test role must be restored.';

  assert not exists (
    select 1 from public.hospitals
    where hospital_id in (hospital_a_id, hospital_b_id)
      or slug like 'sylhet-mag-osmani%'
  ), 'Test hospitals were not rolled back.';

  assert not exists (
    select 1 from auth.users where id in (super_admin_id, hospital_admin_id)
  ), 'Test users were not rolled back.';

  raise notice 'PASS: hospital management checks';
end;
$test$;
