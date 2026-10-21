-- Development database test. Keep the final ROLLBACK.

begin;

set local plpgsql.check_asserts = on;

do $tests$
declare
  v_hospital_a constant uuid :=
    '81000000-0000-4000-8000-000000000001';
  v_hospital_b constant uuid :=
    '81000000-0000-4000-8000-000000000002';

  v_department_a constant uuid :=
    '82000000-0000-4000-8000-000000000001';
  v_department_b constant uuid :=
    '82000000-0000-4000-8000-000000000002';

  v_room_a constant uuid :=
    '83000000-0000-4000-8000-000000000001';
  v_room_b constant uuid :=
    '83000000-0000-4000-8000-000000000002';

  v_test_a constant uuid :=
    '84000000-0000-4000-8000-000000000001';
  v_test_b constant uuid :=
    '84000000-0000-4000-8000-000000000002';

  v_item_a constant uuid :=
    '85000000-0000-4000-8000-000000000001';
  v_item_b constant uuid :=
    '85000000-0000-4000-8000-000000000002';

  v_case record;
  v_rejected boolean;
  v_actual_state text;
  v_rejections integer := 0;
begin
  assert current_user = 'postgres',
    'Run this test using the postgres query role.';

  assert exists (
    select 1
    from public.hospitals
    where hospital_id =
      '10000000-0000-4000-8000-000000000001'::uuid
      and is_demo = true
  ), 'Run the demonstration seed before these tests.';

  assert not exists (
    select 1
    from public.hospitals
    where hospital_id in (v_hospital_a, v_hospital_b)
  ), 'Fixture hospital IDs already exist. Stop and inspect the data.';

  insert into public.hospitals (
    hospital_id,
    slug,
    name_bn,
    name_en
  )
  values
    (
      v_hospital_a,
      'constraint-fixture-a',
      'ডেটাবেস পরীক্ষার হাসপাতাল এ',
      'Database Fixture Hospital A'
    ),
    (
      v_hospital_b,
      'constraint-fixture-b',
      'ডেটাবেস পরীক্ষার হাসপাতাল বি',
      'Database Fixture Hospital B'
    );

  insert into public.departments (
    department_id,
    hospital_id,
    slug,
    name_bn,
    name_en,
    updated_at
  )
  values
    (
      v_department_a,
      v_hospital_a,
      'fixture-department',
      'ডেটাবেস পরীক্ষার বিভাগ',
      'Fixture Department',
      '2000-01-01 00:00:00+00'
    ),
    (
      v_department_b,
      v_hospital_b,
      'fixture-department',
      'ডেটাবেস পরীক্ষার বিভাগ',
      'Fixture Department',
      '2000-01-01 00:00:00+00'
    );

  insert into public.rooms (
    room_id,
    hospital_id,
    department_id,
    slug,
    name_bn,
    name_en,
    building_name_bn,
    building_name_en,
    floor_number,
    floor_label_bn,
    floor_label_en,
    room_number
  )
  select
    fixture.room_id,
    fixture.hospital_id,
    fixture.department_id,
    fixture.slug,
    'ডেটাবেস পরীক্ষার কক্ষ',
    'Database Fixture Room',
    'ডেটাবেস পরীক্ষার ভবন',
    'Database Fixture Building',
    0,
    'নিচতলা',
    'Ground Floor',
    fixture.slug
  from (
    values
      (
        v_room_a,
        v_hospital_a,
        v_department_a,
        'fixture-room-a'
      ),
      (
        v_room_b,
        v_hospital_b,
        v_department_b,
        'fixture-room-b'
      )
  ) as fixture (
    room_id,
    hospital_id,
    department_id,
    slug
  );

  insert into public.tests (
    test_id,
    hospital_id,
    department_id,
    room_id,
    slug,
    name_bn,
    name_en,
    explanation_bn,
    explanation_en
  )
  select
    fixture.test_id,
    fixture.hospital_id,
    fixture.department_id,
    fixture.room_id,
    fixture.slug,
    'ডেটাবেস পরীক্ষার রেকর্ড',
    'Database Fixture Test',
    'শুধু ডেটাবেস পরীক্ষার অস্থায়ী রেকর্ড।',
    'Temporary database fixture only.'
  from (
    values
      (
        v_test_a,
        v_hospital_a,
        v_department_a,
        v_room_a,
        'fixture-test-a'
      ),
      (
        v_test_b,
        v_hospital_b,
        v_department_b,
        v_room_b,
        'fixture-test-b'
      )
  ) as fixture (
    test_id,
    hospital_id,
    department_id,
    room_id,
    slug
  );

  assert (
    select
      cost_amount is null
      and cost_type is null
      and fasting_required is null
      and token_required is null
      and appointment_required is null
    from public.tests
    where test_id = v_test_a
  ), 'Unknown test requirements must remain NULL.';

  update public.tests
  set cost_type = 'paid',
      cost_amount = 123.45
  where test_id = v_test_a;

  insert into public.checklist_items (
    item_id,
    hospital_id,
    slug,
    name_bn,
    name_en
  )
  values
    (
      v_item_a,
      v_hospital_a,
      'fixture-item',
      'ডেটাবেস পরীক্ষার উপকরণ',
      'Database Fixture Item'
    ),
    (
      v_item_b,
      v_hospital_b,
      'fixture-item',
      'ডেটাবেস পরীক্ষার উপকরণ',
      'Database Fixture Item'
    );

  insert into public.test_aliases (
    hospital_id,
    test_id,
    alias,
    language
  )
  values (
    v_hospital_a,
    v_test_a,
    'fixture alias',
    'en'
  );

  insert into public.test_checklist_items (
    hospital_id,
    test_id,
    item_id
  )
  values (
    v_hospital_a,
    v_test_a,
    v_item_a
  );

  for v_case in
    select *
    from (
      values
      (
        'blank hospital name',
        '23514',
        format(
          'update public.hospitals set name_bn = %L where hospital_id = %L::uuid',
          ' ',
          v_hospital_a
        )
      ),
      (
        'cross-hospital room department',
        '23503',
        format(
          'update public.rooms set department_id = %L::uuid where room_id = %L::uuid',
          v_department_b,
          v_room_a
        )
      ),
      (
        'cross-hospital test department',
        '23503',
        format(
          'update public.tests set department_id = %L::uuid where test_id = %L::uuid',
          v_department_b,
          v_test_a
        )
      ),
      (
        'cross-hospital test room',
        '23503',
        format(
          'update public.tests set room_id = %L::uuid where test_id = %L::uuid',
          v_room_b,
          v_test_a
        )
      ),
      (
        'cross-hospital payment room',
        '23503',
        format(
          'update public.tests set payment_room_id = %L::uuid where test_id = %L::uuid',
          v_room_b,
          v_test_a
        )
      ),
      (
        'cross-hospital alias',
        '23503',
        format(
          $sql$
            insert into public.test_aliases (
              hospital_id, test_id, alias, language
            )
            values (%L::uuid, %L::uuid, 'cross alias', 'en')
          $sql$,
          v_hospital_a,
          v_test_b
        )
      ),
      (
        'cross-hospital preparation',
        '23503',
        format(
          $sql$
            insert into public.test_preparations (
              hospital_id,
              test_id,
              instruction_bn,
              instruction_en,
              display_order
            )
            values (
              %L::uuid,
              %L::uuid,
              'ডেটাবেস পরীক্ষার নির্দেশনা',
              'Database fixture instruction',
              1
            )
          $sql$,
          v_hospital_a,
          v_test_b
        )
      ),
      (
        'cross-hospital checklist item',
        '23503',
        format(
          $sql$
            insert into public.test_checklist_items (
              hospital_id, test_id, item_id
            )
            values (%L::uuid, %L::uuid, %L::uuid)
          $sql$,
          v_hospital_a,
          v_test_a,
          v_item_b
        )
      ),
      (
        'cross-hospital notice room',
        '23503',
        format(
          $sql$
            insert into public.notices (
              hospital_id,
              room_id,
              title_bn,
              title_en,
              message_bn,
              message_en
            )
            values (
              %L::uuid,
              %L::uuid,
              'ডেটাবেস পরীক্ষা',
              'Database fixture',
              'অস্থায়ী পরীক্ষার বার্তা',
              'Temporary fixture message'
            )
          $sql$,
          v_hospital_a,
          v_room_b
        )
      ),
      (
        'cross-hospital report room',
        '23503',
        format(
          $sql$
            insert into public.broker_reports (
              hospital_id, room_id, category
            )
            values (%L::uuid, %L::uuid, 'overcharging')
          $sql$,
          v_hospital_a,
          v_room_b
        )
      ),
      (
        'free test with positive price',
        '23514',
        format(
          $sql$
            update public.tests
            set cost_type = 'free', cost_amount = 10
            where test_id = %L::uuid
          $sql$,
          v_test_a
        )
      ),
      (
        'free test with unknown price',
        '23514',
        format(
          $sql$
            update public.tests
            set cost_type = 'free', cost_amount = null
            where test_id = %L::uuid
          $sql$,
          v_test_a
        )
      ),
      (
        'unknown cost type with known amount',
        '23514',
        format(
          $sql$
            update public.tests
            set cost_type = null, cost_amount = 10
            where test_id = %L::uuid
          $sql$,
          v_test_a
        )
      ),
      (
        'negative price',
        '23514',
        format(
          $sql$
            update public.tests
            set cost_type = 'paid', cost_amount = -1
            where test_id = %L::uuid
          $sql$,
          v_test_a
        )
      ),
      (
        'verified price without source',
        '23514',
        format(
          $sql$
            update public.tests
            set price_verified_at = now()
            where test_id = %L::uuid
          $sql$,
          v_test_a
        )
      ),
      (
        'duplicate normalized alias',
        '23505',
        format(
          $sql$
            insert into public.test_aliases (
              hospital_id, test_id, alias, language
            )
            values (
              %L::uuid,
              %L::uuid,
              ' FIXTURE ALIAS ',
              'en'
            )
          $sql$,
          v_hospital_a,
          v_test_a
        )
      ),
      (
        'duplicate checklist link',
        '23505',
        format(
          $sql$
            insert into public.test_checklist_items (
              hospital_id, test_id, item_id
            )
            values (%L::uuid, %L::uuid, %L::uuid)
          $sql$,
          v_hospital_a,
          v_test_a,
          v_item_a
        )
      ),
      (
        'one-language operating hours',
        '23514',
        format(
          $sql$
            update public.tests
            set operating_hours_bn = 'ডেটাবেস পরীক্ষা',
                operating_hours_en = null
            where test_id = %L::uuid
          $sql$,
          v_test_a
        )
      ),
      (
        'notice ending before it starts',
        '23514',
        format(
          $sql$
            insert into public.notices (
              hospital_id,
              title_bn,
              title_en,
              message_bn,
              message_en,
              starts_at,
              ends_at
            )
            values (
              %L::uuid,
              'ডেটাবেস পরীক্ষা',
              'Database fixture',
              'অস্থায়ী পরীক্ষার বার্তা',
              'Temporary fixture message',
              now(),
              now() - interval '1 hour'
            )
          $sql$,
          v_hospital_a
        )
      ),
      (
        'invalid preparation order',
        '23514',
        format(
          $sql$
            insert into public.test_preparations (
              hospital_id,
              test_id,
              instruction_bn,
              instruction_en,
              display_order
            )
            values (
              %L::uuid,
              %L::uuid,
              'ডেটাবেস পরীক্ষার নির্দেশনা',
              'Database fixture instruction',
              0
            )
          $sql$,
          v_hospital_a,
          v_test_a
        )
      )
    ) as cases (
      label,
      expected_state,
      statement
    )
  loop
    v_rejected := false;

    begin
      execute v_case.statement;
    exception
      when others then
        get stacked diagnostics
          v_actual_state = returned_sqlstate;

        if v_actual_state <> v_case.expected_state then
          raise exception
            'Case "%" expected SQLSTATE %, got %: %',
            v_case.label,
            v_case.expected_state,
            v_actual_state,
            sqlerrm;
        end if;

        v_rejected := true;
    end;

    if not v_rejected then
      raise exception
        'Invalid data was accepted: %',
        v_case.label;
    end if;

    v_rejections := v_rejections + 1;
  end loop;

  assert v_rejections = 20,
    'Expected all 20 rejection cases to execute.';

  update public.tests
  set cost_type = 'free',
      cost_amount = 0
  where test_id = v_test_a;

  assert (
    select cost_type = 'free' and cost_amount = 0
    from public.tests
    where test_id = v_test_a
  ), 'A valid free test must be accepted.';

  update public.tests
  set cost_type = 'paid',
      cost_amount = 123.45
  where test_id = v_test_a;

  assert (
    select cost_amount = 123.45
    from public.tests
    where test_id = v_test_a
  ), 'Decimal prices must be stored accurately.';

  assert (
    select count(*) = 2
    from public.departments
    where hospital_id in (v_hospital_a, v_hospital_b)
      and slug = 'fixture-department'
  ), 'Different hospitals must be able to reuse a department slug.';

  update public.departments
  set name_en = 'Updated Fixture Department'
  where department_id = v_department_a;

  assert (
    select updated_at > '2000-01-01 00:00:00+00'::timestamptz
    from public.departments
    where department_id = v_department_a
  ), 'The updated_at trigger did not run.';
end;
$tests$;

rollback;