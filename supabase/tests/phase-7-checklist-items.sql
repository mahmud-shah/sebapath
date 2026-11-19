do $test$
declare
  test_user_id uuid := gen_random_uuid();
  hospital_a_id uuid := gen_random_uuid();
  hospital_b_id uuid := gen_random_uuid();
  missing_hospital_id uuid := gen_random_uuid();
  item_b_id uuid := gen_random_uuid();
  saved jsonb;
  created jsonb;
  described jsonb;
  listing jsonb;
  audit_count integer;
  completed boolean := false;
  save_signature text :=
    'public.save_staff_checklist_item(uuid,uuid,text,text,text,text,text,boolean,bigint)';
  get_signature text := 'public.get_staff_checklist_items(uuid)';
  role_name text;
  invalid record;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  foreach role_name in array array['anon', 'service_role'] loop
    assert not has_function_privilege(role_name, save_signature, 'execute'),
      format('%s must not save checklist items.', role_name);
    assert not has_function_privilege(role_name, get_signature, 'execute'),
      format('%s must not list staff checklist items.', role_name);
  end loop;

  assert has_function_privilege('authenticated', save_signature, 'execute')
    and has_function_privilege('authenticated', get_signature, 'execute'),
    'Authenticated users must be able to call the checklist item functions.';

  assert not has_function_privilege(
    'anon', 'sebapath_private.set_checklist_item_revision()', 'execute'
  ), 'Anonymous users must not execute the revision function directly.';

  foreach role_name in array array['anon', 'authenticated'] loop
    assert not has_any_column_privilege(role_name, 'public.checklist_items', 'INSERT')
      and not has_any_column_privilege(role_name, 'public.checklist_items', 'UPDATE')
      and not has_table_privilege(role_name, 'public.checklist_items', 'DELETE')
      and not has_table_privilege(role_name, 'public.checklist_items', 'TRUNCATE'),
      format('%s must not write checklist items directly.', role_name);
  end loop;

  assert has_table_privilege('anon', 'public.checklist_items', 'SELECT'),
    'Patients must still be able to read checklist items.';

  begin
    insert into auth.users (id, email, email_confirmed_at, is_anonymous)
    values (
      test_user_id,
      'checklist-items-' || test_user_id::text || '@example.invalid',
      now(),
      false
    );

    insert into public.hospitals (hospital_id, slug, name_bn, name_en, is_demo, is_active)
    values
      (hospital_a_id, 'checklist-a-' || hospital_a_id::text, 'হাসপাতাল ক', 'Checklist A', true, true),
      (hospital_b_id, 'checklist-b-' || hospital_b_id::text, 'হাসপাতাল খ', 'Checklist B', true, true);

    insert into public.checklist_items (item_id, hospital_id, slug, name_bn, name_en, revision)
    values (item_b_id, hospital_b_id, 'national-id', 'জাতীয় পরিচয়পত্র', 'National ID', 41);

    assert (select revision from public.checklist_items where item_id = item_b_id) = 0,
      'New items must start at revision 0 whatever is supplied.';

    update public.checklist_items set name_en = 'National ID card', revision = 99
    where item_id = item_b_id;

    assert (select revision from public.checklist_items where item_id = item_b_id) = 1,
      'Every update must add exactly one revision.';

    perform set_config('request.jwt.claim.sub', test_user_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('role', 'authenticated', 'sub', test_user_id, 'aal', 'aal1')::text,
      true
    );

    execute 'set local role authenticated';

    begin
      perform public.get_staff_checklist_items(hospital_a_id);
      raise exception 'FAIL: aal1 listing was accepted.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'MFA_REQUIRED', 'Listing must require MFA.';
    end;

    begin
      perform public.save_staff_checklist_item(
        hospital_a_id, null, 'prescription', 'প্রেসক্রিপশন', 'Prescription', null, null, true, null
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
      perform public.save_staff_checklist_item(
        hospital_a_id, null, 'prescription', 'প্রেসক্রিপশন', 'Prescription', null, null, true, null
      );
      raise exception 'FAIL: an unassigned account saved an item.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'MFA alone must not allow saving.';
    end;

    execute 'reset role';

    insert into public.hospital_admins (hospital_id, user_id, is_active, revision)
    values (hospital_a_id, test_user_id, true, 0);

    execute 'set local role authenticated';

    assert public.get_staff_checklist_items(hospital_a_id) = jsonb_build_object(
      'user_id', test_user_id, 'hospital_id', hospital_a_id, 'items', '[]'::jsonb
    ), 'An empty hospital must return an empty list.';

    created := public.save_staff_checklist_item(
      hospital_a_id, null, 'prescription', ' প্রেসক্রিপশন ', ' Prescription ',
      ' ডাক্তারের লেখা কাগজ ', ' The doctor''s note ', true, null
    );

    assert created ->> 'hospital_id' = hospital_a_id::text
      and created ->> 'slug' = 'prescription'
      and created ->> 'name_bn' = 'প্রেসক্রিপশন'
      and created ->> 'name_en' = 'Prescription'
      and created ->> 'description_bn' = 'ডাক্তারের লেখা কাগজ'
      and created ->> 'description_en' = 'The doctor''s note'
      and created -> 'is_active' = 'true'::jsonb
      and created -> 'revision' = '0'::jsonb,
      'A new item must be saved trimmed at revision 0.';

    begin
      perform public.save_staff_checklist_item(
        hospital_a_id, null, 'prescription', 'অন্য', 'Other', null, null, true, null
      );
      raise exception 'FAIL: a duplicate slug was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'CHECKLIST_ITEM_SLUG_CONFLICT', 'A repeated slug must conflict.';
    end;

    saved := public.save_staff_checklist_item(
      hospital_a_id, (created ->> 'item_id')::uuid, 'prescription', 'প্রেসক্রিপশন',
      'Prescription', null, null, false, 0
    );

    assert saved -> 'revision' = '1'::jsonb
      and saved -> 'description_bn' = 'null'::jsonb
      and saved -> 'description_en' = 'null'::jsonb
      and saved -> 'is_active' = 'false'::jsonb,
      'An update must clear the description, deactivate and add one revision.';

    assert public.save_staff_checklist_item(
      hospital_a_id, (created ->> 'item_id')::uuid, 'prescription', 'প্রেসক্রিপশন',
      'Prescription', null, null, false, 1
    ) = saved, 'An unchanged save must return the current item.';

    described := public.save_staff_checklist_item(
      hospital_a_id, (created ->> 'item_id')::uuid, 'prescription', 'প্রেসক্রিপশন',
      'Prescription', 'মূল কপি', 'Original copy', false, 1
    );

    assert described -> 'revision' = '2'::jsonb
      and described ->> 'description_en' = 'Original copy',
      'A description-only change must be saved as a new revision.';

    begin
      perform public.save_staff_checklist_item(
        hospital_a_id, (created ->> 'item_id')::uuid, 'prescription', 'প্রেসক্রিপশন',
        'Prescription', null, null, true, 1
      );
      raise exception 'FAIL: a stale revision was accepted.';
    exception
      when raise_exception then
        assert sqlerrm = 'CHECKLIST_ITEM_CHANGE_CONFLICT', 'A stale revision must conflict.';
    end;

    begin
      perform public.save_staff_checklist_item(
        hospital_a_id, item_b_id, 'national-id', 'জাতীয় পরিচয়পত্র', 'National ID',
        null, null, true, 1
      );
      raise exception 'FAIL: another hospital''s item was saved.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'CHECKLIST_ITEM_NOT_FOUND', 'An item from another hospital must not save.';
    end;

    begin
      perform public.save_staff_checklist_item(
        hospital_b_id, null, 'x-ray-film', 'ফিল্ম', 'Film', null, null, true, null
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
          ('A', 'নাম', 'Name', null::text, null::text, true, null::bigint),
          ('a', 'নাম', 'Name', null, null, true, null),
          ('bad--slug', 'নাম', 'Name', null, null, true, null),
          (repeat('a', 121), 'নাম', 'Name', null, null, true, null),
          ('valid', ' ', 'Name', null, null, true, null),
          ('valid', 'নাম', repeat('x', 241), null, null, true, null),
          ('valid', 'নাম', 'Name', 'বিবরণ', null, true, null),
          ('valid', 'নাম', 'Name', null, 'Description', true, null),
          ('valid', 'নাম', 'Name', 'বিবরণ', ' ', true, null),
          ('valid', 'নাম', 'Name', repeat('অ', 1001), 'Description', true, null),
          ('valid', 'নাম', 'Name', null, null, null, null),
          ('valid', 'নাম', 'Name', null, null, true, 0)
      ) as cases(slug, name_bn, name_en, description_bn, description_en, is_active, revision)
    loop
      begin
        perform public.save_staff_checklist_item(
          hospital_a_id, null, invalid.slug, invalid.name_bn, invalid.name_en,
          invalid.description_bn, invalid.description_en, invalid.is_active, invalid.revision
        );
        raise exception 'FAIL: invalid item % was accepted.', invalid;
      exception
        when invalid_parameter_value then
          assert sqlerrm = 'INVALID_CHECKLIST_ITEM_CHANGE',
            format('Invalid item %s must be rejected.', invalid);
      end;
    end loop;

    begin
      perform public.save_staff_checklist_item(
        hospital_a_id, (created ->> 'item_id')::uuid, 'prescription', 'নাম', 'Name',
        null, null, true, null
      );
      raise exception 'FAIL: an update without a revision was accepted.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'INVALID_CHECKLIST_ITEM_CHANGE', 'Updates must include a revision.';
    end;

    perform public.save_staff_checklist_item(
      hospital_a_id, null, 'national-id', 'জাতীয় পরিচয়পত্র', 'National ID',
      'ছবিসহ', 'With photo', true, null
    );

    perform public.save_staff_checklist_item(
      hospital_a_id, null, 'long-description', 'নাম', 'Name',
      repeat('অ', 1000), repeat('x', 1000), true, null
    );

    listing := public.get_staff_checklist_items(hospital_a_id);

    assert listing ->> 'user_id' = test_user_id::text
      and listing ->> 'hospital_id' = hospital_a_id::text,
      'The listing must identify the caller and hospital.';

    assert (
      select array_agg(item.value ->> 'slug' order by item.position)
      from jsonb_array_elements(listing -> 'items') with ordinality as item(value, position)
    ) = array['long-description', 'national-id', 'prescription'],
      'Items must be ordered by slug and include inactive items.';

    assert listing #> '{items,2}' = described,
      'Listed items must match the saved fields and revision.';

    assert not exists (
      select 1 from jsonb_array_elements(listing -> 'items') as item
      where item.value ->> 'item_id' = item_b_id::text
    ), 'Hospital B items must not appear for Hospital A.';

    begin
      insert into public.checklist_items (hospital_id, slug, name_bn, name_en)
      values (hospital_a_id, 'direct', 'সরাসরি', 'Direct');
      raise exception 'FAIL: a direct insert was accepted.';
    exception
      when insufficient_privilege then null;
    end;

    execute 'reset role';

    select count(*) into audit_count
    from sebapath_private.checklist_item_audit_log
    where hospital_id = hospital_a_id;

    assert audit_count = 5,
      'Each change must be audited once and unchanged saves must not be audited.';

    assert exists (
      select 1 from sebapath_private.checklist_item_audit_log
      where item_id = (created ->> 'item_id')::uuid
        and actor_user_id = test_user_id
        and previous_value = created
        and next_value = saved
    ), 'The audit record must hold the actor and both versions.';

    assert (select revision from public.checklist_items where item_id = item_b_id) = 1,
      'Hospital B items must be untouched.';

    update public.hospital_admins
    set is_active = false, revision = revision + 1
    where hospital_id = hospital_a_id and user_id = test_user_id;

    execute 'set local role authenticated';

    begin
      perform public.get_staff_checklist_items(hospital_a_id);
      raise exception 'FAIL: a revoked admin listed items.';
    exception
      when insufficient_privilege then
        assert sqlerrm = 'HOSPITAL_ACCESS_REQUIRED', 'Revocation must stop listing.';
    end;

    execute 'reset role';

    insert into sebapath_private.super_admins (user_id, is_active, revision)
    values (test_user_id, true, 0);

    execute 'set local role authenticated';

    assert jsonb_array_length(public.get_staff_checklist_items(hospital_b_id) -> 'items') = 1,
      'A super admin must list items for any hospital.';

    begin
      perform public.get_staff_checklist_items(missing_hospital_id);
      raise exception 'FAIL: a missing hospital was listed.';
    exception
      when invalid_parameter_value then
        assert sqlerrm = 'HOSPITAL_NOT_FOUND', 'A missing hospital must be reported.';
    end;

    begin
      perform public.save_staff_checklist_item(
        missing_hospital_id, null, 'x-ray-film', 'ফিল্ম', 'Film', null, null, true, null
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
      message = 'CHECKLIST_ITEMS_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed or sqlerrm <> 'CHECKLIST_ITEMS_TEST_ROLLBACK' then
        raise;
      end if;
  end;

  assert current_user = 'postgres', 'The original database role must be restored.';

  assert not exists (select 1 from auth.users where id = test_user_id),
    'The test account must have been rolled back.';

  assert not exists (
    select 1 from public.checklist_items where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The test items must have been rolled back.';

  assert not exists (
    select 1 from sebapath_private.checklist_item_audit_log
    where hospital_id in (hospital_a_id, hospital_b_id)
  ), 'The audit records must have been rolled back.';

  raise notice
    'PASS: checklist item revisions, saves, listing, MFA, isolation, conflicts, validation, audit and cleanup';
end;
$test$;
