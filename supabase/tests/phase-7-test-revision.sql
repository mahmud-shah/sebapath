do $test$
declare
  test_hospital_id uuid := gen_random_uuid();
  test_department_id uuid := gen_random_uuid();
  test_test_id uuid := gen_random_uuid();
  actual_revision bigint;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

  assert not has_function_privilege(
    'anon',
    'sebapath_private.set_test_revision()',
    'execute'
  ), 'Anonymous users must not execute the revision function directly.';

  assert not has_function_privilege(
    'authenticated',
    'sebapath_private.set_test_revision()',
    'execute'
  ), 'Authenticated users must not execute the revision function directly.';

  assert not has_function_privilege(
    'service_role',
    'sebapath_private.set_test_revision()',
    'execute'
  ), 'The service role must not execute the revision function directly.';

  begin
    insert into public.hospitals (
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_demo,
      is_active
    )
    values (
      test_hospital_id,
      'test-revision-' || test_hospital_id::text,
      'পরীক্ষামূলক হাসপাতাল',
      'Test Revision Hospital',
      true,
      false
    );

    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    values (
      test_department_id,
      test_hospital_id,
      'revision-test-department',
      'পরীক্ষামূলক বিভাগ',
      'Revision Test Department'
    );

    insert into public.tests (
      test_id,
      hospital_id,
      department_id,
      slug,
      name_bn,
      name_en,
      explanation_bn,
      explanation_en,
      revision
    )
    values (
      test_test_id,
      test_hospital_id,
      test_department_id,
      'revision-test',
      'পরীক্ষামূলক পরীক্ষা',
      'Revision Test',
      'পরীক্ষার ব্যাখ্যা',
      'Test explanation',
      99
    )
    returning revision into actual_revision;

    assert actual_revision = 0,
      'A new test must start at revision zero.';

    update public.tests
    set name_en = 'Updated Revision Test'
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 1,
      'Editing a test must increment its revision.';

    update public.tests
    set is_active = false
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 2,
      'Deactivating a test must increment its revision.';

    update public.tests
    set name_bn = 'হালনাগাদ পরীক্ষামূলক পরীক্ষা',
        revision = 0
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 3,
      'An update must not reset the revision.';

    update public.tests
    set revision = 999
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 4,
      'An update must not supply an arbitrary revision.';

    update public.tests
    set name_en = name_en
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 5,
      'Every physical update must increment the revision.';

    update public.tests
    set cost_type = 'paid',
        cost_amount = 150.00,
        price_source = 'Demo fee list',
        price_verified_at = clock_timestamp()
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 6,
      'Updating price details must increment the revision.';

    begin
      update public.tests
      set price_source = null
      where test_id = test_test_id;

      raise exception 'FAIL: a verified price without a source was accepted.';
    exception
      when check_violation then
        null;
    end;

    select revision
    into actual_revision
    from public.tests
    where test_id = test_test_id;

    assert actual_revision = 6,
      'A failed update must not advance the stored revision.';

    assert exists (
      select 1
      from public.tests
      where test_id = test_test_id
        and price_verified_at is not null
        and price_source = 'Demo fee list'
    ), 'A failed update must preserve the existing price verification.';

    update public.tests
    set cost_type = null,
        cost_amount = null,
        price_source = null,
        price_verified_at = null
    where test_id = test_test_id
    returning revision into actual_revision;

    assert actual_revision = 7,
      'Clearing price details must increment the revision.';

    completed := true;

    raise exception using
      errcode = 'ZX001',
      message = 'TEST_REVISION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'TEST_REVISION_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

  assert not exists (
    select 1
    from public.tests
    where test_id = test_test_id
  ), 'The test record must have been rolled back.';

  assert not exists (
    select 1
    from public.departments
    where department_id = test_department_id
  ), 'The test department must have been rolled back.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id = test_hospital_id
  ), 'The test hospital must have been rolled back.';

  raise notice
    'PASS: test revision initialization, increments, price constraint and cleanup checks';
end;
$test$;
