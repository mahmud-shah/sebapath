BEGIN;

SET LOCAL plpgsql.check_asserts = on;

DO $setup$
BEGIN
  ASSERT current_user = 'postgres',
    'Run the complete script as postgres.';

  ASSERT to_regprocedure(
    'public.submit_broker_report(uuid,text,uuid,text)'
  ) IS NOT NULL, 'The report submission and place migrations must run first.';
END;
$setup$;

INSERT INTO public.hospitals (
  hospital_id,
  slug,
  name_bn,
  name_en,
  is_active
)
VALUES
  (
    'a1000000-0000-4000-8000-000000000001',
    'report-fixture-a',
    'পরীক্ষামূলক হাসপাতাল এ',
    'Report fixture hospital A',
    true
  ),
  (
    'a1000000-0000-4000-8000-000000000002',
    'report-fixture-b',
    'পরীক্ষামূলক হাসপাতাল বি',
    'Report fixture hospital B',
    true
  ),
  (
    'a1000000-0000-4000-8000-000000000003',
    'report-fixture-inactive',
    'নিষ্ক্রিয় পরীক্ষামূলক হাসপাতাল',
    'Inactive report fixture hospital',
    false
  );

INSERT INTO public.rooms (
  room_id,
  hospital_id,
  slug,
  name_bn,
  name_en,
  building_name_bn,
  building_name_en,
  floor_number,
  floor_label_bn,
  floor_label_en,
  room_number,
  is_active
)
VALUES
  (
    'a3000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000001',
    'report-room-active',
    'পরীক্ষামূলক কক্ষ',
    'Active fixture room',
    'পরীক্ষামূলক ভবন',
    'Fixture building',
    0,
    'নিচতলা',
    'Ground floor',
    'TEST-1',
    true
  ),
  (
    'a3000000-0000-4000-8000-000000000002',
    'a1000000-0000-4000-8000-000000000001',
    'report-room-inactive',
    'নিষ্ক্রিয় পরীক্ষামূলক কক্ষ',
    'Inactive fixture room',
    'পরীক্ষামূলক ভবন',
    'Fixture building',
    0,
    'নিচতলা',
    'Ground floor',
    'TEST-2',
    false
  ),
  (
    'a3000000-0000-4000-8000-000000000003',
    'a1000000-0000-4000-8000-000000000002',
    'report-room-other-hospital',
    'অন্য হাসপাতালের পরীক্ষামূলক কক্ষ',
    'Other hospital fixture room',
    'পরীক্ষামূলক ভবন',
    'Fixture building',
    0,
    'নিচতলা',
    'Ground floor',
    'TEST-3',
    true
  );

SET LOCAL ROLE anon;

DO $anonymous_permission_test$
DECLARE
  v_denied boolean := false;
BEGIN
  ASSERT current_user = 'anon', 'Anonymous role was not selected.';

  BEGIN
    PERFORM public.submit_broker_report(
      'a1000000-0000-4000-8000-000000000001',
      'overcharging',
      NULL
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'Anonymous callers can execute the submission function.';
END;
$anonymous_permission_test$;

RESET ROLE;

SET LOCAL ROLE authenticated;

DO $authenticated_permission_test$
DECLARE
  v_denied boolean := false;
BEGIN
  ASSERT current_user = 'authenticated',
    'Authenticated role was not selected.';

  BEGIN
    PERFORM public.submit_broker_report(
      'a1000000-0000-4000-8000-000000000001',
      'overcharging',
      NULL
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied,
    'Authenticated callers can execute the submission function directly.';
END;
$authenticated_permission_test$;

RESET ROLE;

SET LOCAL ROLE service_role;

DO $submission_tests$
DECLARE
  v_hospital_a CONSTANT uuid :=
    'a1000000-0000-4000-8000-000000000001';
  v_hospital_b CONSTANT uuid :=
    'a1000000-0000-4000-8000-000000000002';
  v_room_a CONSTANT uuid :=
    'a3000000-0000-4000-8000-000000000001';
  v_report_id uuid;
  v_case record;
  v_rejected boolean;
  v_actual_state text;
  v_actual_message text;
BEGIN
  ASSERT current_user = 'service_role',
    'Submission tests must run as service_role.';

  v_report_id := public.submit_broker_report(
    v_hospital_a,
    'broker_solicitation',
    NULL
  );

  ASSERT v_report_id IS NOT NULL, 'Submission returned no report ID.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.broker_reports
    WHERE report_id = v_report_id
      AND hospital_id = v_hospital_a
      AND room_id IS NULL
      AND category = 'broker_solicitation'
      AND status = 'new'
      AND created_at IS NOT NULL
      AND updated_at IS NOT NULL
  ), 'The report without a room was not stored correctly.';

  v_report_id := public.submit_broker_report(
    v_hospital_a,
    'overcharging',
    v_room_a
  );

  ASSERT EXISTS (
    SELECT 1
    FROM public.broker_reports
    WHERE report_id = v_report_id
      AND hospital_id = v_hospital_a
      AND room_id = v_room_a
      AND category = 'overcharging'
      AND status = 'new'
  ), 'The report with a room was not stored correctly.';

  PERFORM public.submit_broker_report(
    v_hospital_a,
    'unofficial_payment',
    NULL
  );

  ASSERT (
    SELECT count(*) = 3
    FROM public.broker_reports
    WHERE hospital_id = v_hospital_a
  ), 'Valid submissions did not create exactly three reports.';

  FOR v_case IN
    SELECT *
    FROM (
      VALUES
        (
          'missing hospital ID',
          NULL::uuid,
          'overcharging'::text,
          NULL::uuid,
          '22023',
          'INVALID_HOSPITAL_ID'
        ),
        (
          'missing category',
          'a1000000-0000-4000-8000-000000000001',
          NULL,
          NULL,
          '22023',
          'INVALID_REPORT_CATEGORY'
        ),
        (
          'unsupported category',
          'a1000000-0000-4000-8000-000000000001',
          'other',
          NULL,
          '22023',
          'INVALID_REPORT_CATEGORY'
        ),
        (
          'missing hospital',
          'a1000000-0000-4000-8000-000000000009',
          'overcharging',
          NULL,
          'P0002',
          'HOSPITAL_NOT_FOUND'
        ),
        (
          'inactive hospital',
          'a1000000-0000-4000-8000-000000000003',
          'overcharging',
          NULL,
          'P0002',
          'HOSPITAL_NOT_FOUND'
        ),
        (
          'missing room',
          'a1000000-0000-4000-8000-000000000001',
          'overcharging',
          'a3000000-0000-4000-8000-000000000009',
          '22023',
          'REPORT_ROOM_UNAVAILABLE'
        ),
        (
          'inactive room',
          'a1000000-0000-4000-8000-000000000001',
          'overcharging',
          'a3000000-0000-4000-8000-000000000002',
          '22023',
          'REPORT_ROOM_UNAVAILABLE'
        ),
        (
          'room from another hospital',
          'a1000000-0000-4000-8000-000000000001',
          'overcharging',
          'a3000000-0000-4000-8000-000000000003',
          '22023',
          'REPORT_ROOM_UNAVAILABLE'
        )
    ) AS cases(
      label,
      hospital_id,
      category,
      room_id,
      expected_state,
      expected_message
    )
  LOOP
    v_rejected := false;

    BEGIN
      PERFORM public.submit_broker_report(
        v_case.hospital_id,
        v_case.category,
        v_case.room_id
      );
    EXCEPTION
      WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS
          v_actual_state = RETURNED_SQLSTATE,
          v_actual_message = MESSAGE_TEXT;

        IF v_actual_state <> v_case.expected_state
          OR v_actual_message <> v_case.expected_message
        THEN
          RAISE EXCEPTION
            'Case "%" expected % / %, got % / %',
            v_case.label,
            v_case.expected_state,
            v_case.expected_message,
            v_actual_state,
            v_actual_message;
        END IF;

        v_rejected := true;
    END;

    ASSERT v_rejected, format('Invalid input was accepted: %s', v_case.label);
  END LOOP;

  ASSERT (
    SELECT count(*) = 3
    FROM public.broker_reports
    WHERE hospital_id = v_hospital_a
  ), 'Rejected submissions unexpectedly created reports.';

  INSERT INTO public.broker_reports (
    hospital_id,
    category,
    created_at,
    updated_at
  )
  SELECT
    v_hospital_a,
    'overcharging',
    pg_catalog.clock_timestamp(),
    pg_catalog.clock_timestamp()
  FROM pg_catalog.generate_series(1, 57);

  UPDATE public.broker_reports
  SET created_at = pg_catalog.clock_timestamp()
  WHERE hospital_id = v_hospital_a;

  ASSERT (
    SELECT count(*) = 60
    FROM public.broker_reports
    WHERE hospital_id = v_hospital_a
  ), 'The rate-limit fixture must contain exactly sixty reports.';

  v_rejected := false;

  BEGIN
    PERFORM public.submit_broker_report(
      v_hospital_a,
      'overcharging',
      NULL
    );
  EXCEPTION
    WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS
        v_actual_state = RETURNED_SQLSTATE,
        v_actual_message = MESSAGE_TEXT;

      IF v_actual_state <> 'P0001'
        OR v_actual_message <> 'REPORT_RATE_LIMITED'
      THEN
        RAISE EXCEPTION
          'Expected REPORT_RATE_LIMITED, got % / %',
          v_actual_state,
          v_actual_message;
      END IF;

      v_rejected := true;
  END;

  ASSERT v_rejected, 'The sixty-first recent report was accepted.';

  ASSERT (
    SELECT count(*) = 60
    FROM public.broker_reports
    WHERE hospital_id = v_hospital_a
  ), 'Rate-limit rejection unexpectedly inserted a report.';

  v_report_id := public.submit_broker_report(
    v_hospital_b,
    'overcharging',
    NULL
  );

  ASSERT EXISTS (
    SELECT 1
    FROM public.broker_reports
    WHERE report_id = v_report_id
      AND hospital_id = v_hospital_b
  ), 'One hospital rate limit blocked another hospital.';

  UPDATE public.broker_reports
  SET created_at = pg_catalog.clock_timestamp() - interval '2 minutes'
  WHERE hospital_id = v_hospital_a;

  v_report_id := public.submit_broker_report(
    v_hospital_a,
    'overcharging',
    NULL
  );

  ASSERT EXISTS (
    SELECT 1
    FROM public.broker_reports
    WHERE report_id = v_report_id
      AND hospital_id = v_hospital_a
      AND status = 'new'
  ), 'Old reports incorrectly consumed the current submission allowance.';

  ASSERT (
    SELECT count(*) = 61
    FROM public.broker_reports
    WHERE hospital_id = v_hospital_a
  ), 'The submission after the rate window was not stored correctly.';
END;
$submission_tests$;

RESET ROLE;

ROLLBACK;