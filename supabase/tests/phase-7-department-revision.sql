do $test$
declare
  test_hospital_id uuid := gen_random_uuid();
  test_department_id uuid := gen_random_uuid();
  actual_revision bigint;
  completed boolean := false;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this test as postgres.';
  end if;

  if current_setting('plpgsql.check_asserts') <> 'on' then
    raise exception 'Enable plpgsql.check_asserts before running this test.';
  end if;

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
      'revision-test-' || test_hospital_id::text,
      'পরীক্ষামূলক হাসপাতাল',
      'Revision Test Hospital',
      true,
      false
    );

    insert into public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en,
      is_active,
      revision
    )
    values (
      test_department_id,
      test_hospital_id,
      'revision-test',
      'পরীক্ষামূলক বিভাগ',
      'Revision Test Department',
      true,
      99
    )
    returning revision into actual_revision;

    assert actual_revision = 0,
      'A new department must start at revision zero.';

    update public.departments
    set name_en = 'Updated Test Department'
    where department_id = test_department_id
    returning revision into actual_revision;

    assert actual_revision = 1,
      'Editing a department must increment its revision.';

    update public.departments
    set is_active = false
    where department_id = test_department_id
    returning revision into actual_revision;

    assert actual_revision = 2,
      'Deactivating a department must increment its revision.';

    update public.departments
    set name_bn = 'হালনাগাদ পরীক্ষামূলক বিভাগ',
        revision = 0
    where department_id = test_department_id
    returning revision into actual_revision;

    assert actual_revision = 3,
      'An update must not reset the revision.';

    update public.departments
    set revision = 999
    where department_id = test_department_id
    returning revision into actual_revision;

    assert actual_revision = 4,
      'An update must not supply an arbitrary revision.';

    update public.departments
    set name_en = name_en
    where department_id = test_department_id
    returning revision into actual_revision;

    assert actual_revision = 5,
      'Every update must increment the revision, including unchanged values.';

    update public.departments
    set is_active = true
    where department_id = test_department_id
    returning revision into actual_revision;

    assert actual_revision = 6,
      'Reactivating a department must increment its revision.';

    completed := true;

    -- Roll back all fixtures after successful assertions.
    raise exception using
      errcode = 'ZX001',
      message = 'DEPARTMENT_REVISION_TEST_ROLLBACK';

  exception
    when sqlstate 'ZX001' then
      if not completed
        or sqlerrm <> 'DEPARTMENT_REVISION_TEST_ROLLBACK'
      then
        raise;
      end if;
  end;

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
    'PASS: department revision initialization, increments and cleanup checks';
end;
$test$;