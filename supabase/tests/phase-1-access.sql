BEGIN;

SET LOCAL plpgsql.check_asserts = on;

DO $setup$
BEGIN
  ASSERT current_user = 'postgres',
    'Run the complete script as postgres in the Supabase SQL Editor.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.hospitals
    WHERE hospital_id = '10000000-0000-4000-8000-000000000001'
      AND is_demo
  ), 'The demonstration seed must exist before running this test.';
END;
$setup$;

INSERT INTO public.hospitals (
  hospital_id,
  slug,
  name_bn,
  name_en
)
VALUES
  (
    '91000000-0000-4000-8000-000000000001',
    'access-fixture-a',
    'পরীক্ষামূলক হাসপাতাল এ',
    'Access fixture hospital A'
  ),
  (
    '91000000-0000-4000-8000-000000000002',
    'access-fixture-b',
    'পরীক্ষামূলক হাসপাতাল বি',
    'Access fixture hospital B'
  );

INSERT INTO public.departments (
  department_id,
  hospital_id,
  slug,
  name_bn,
  name_en
)
VALUES
  (
    '92000000-0000-4000-8000-000000000001',
    '91000000-0000-4000-8000-000000000001',
    'access-department',
    'পরীক্ষামূলক বিভাগ',
    'Access fixture department A'
  ),
  (
    '92000000-0000-4000-8000-000000000002',
    '91000000-0000-4000-8000-000000000002',
    'access-department',
    'পরীক্ষামূলক বিভাগ',
    'Access fixture department B'
  );

INSERT INTO public.tests (
  test_id,
  hospital_id,
  department_id,
  slug,
  name_bn,
  name_en,
  explanation_bn,
  explanation_en
)
VALUES
  (
    '94000000-0000-4000-8000-000000000001',
    '91000000-0000-4000-8000-000000000001',
    '92000000-0000-4000-8000-000000000001',
    'access-test',
    'পরীক্ষামূলক টেস্ট এ',
    'Access fixture test A',
    'শুধু ডেটাবেস পরীক্ষার জন্য।',
    'Database testing only.'
  ),
  (
    '94000000-0000-4000-8000-000000000002',
    '91000000-0000-4000-8000-000000000002',
    '92000000-0000-4000-8000-000000000002',
    'access-test',
    'পরীক্ষামূলক টেস্ট বি',
    'Access fixture test B',
    'শুধু ডেটাবেস পরীক্ষার জন্য।',
    'Database testing only.'
  );

INSERT INTO public.broker_reports (
  report_id,
  hospital_id,
  category
)
VALUES
  (
    '96000000-0000-4000-8000-000000000001',
    '91000000-0000-4000-8000-000000000001',
    'overcharging'
  ),
  (
    '96000000-0000-4000-8000-000000000002',
    '91000000-0000-4000-8000-000000000002',
    'overcharging'
  );

INSERT INTO auth.users (id, email, email_confirmed_at)
VALUES (
  '99000000-0000-4000-8000-000000000001',
  'phase-1-admin-001@example.invalid',
  now() - interval '1 minute'
);

INSERT INTO public.hospital_admins (
  hospital_id,
  user_id
)
VALUES (
  '91000000-0000-4000-8000-000000000001',
  '99000000-0000-4000-8000-000000000001'
);

SET LOCAL request.jwt.claim.sub = '';
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SET LOCAL ROLE anon;

DO $anonymous_tests$
DECLARE
  v_denied boolean;
BEGIN
  ASSERT current_user = 'anon', 'Anonymous role was not selected.';
  ASSERT auth.uid() IS NULL, 'Anonymous user unexpectedly has a user ID.';

  ASSERT (
    SELECT count(*) = 2
    FROM public.tests
    WHERE hospital_id IN (
      '91000000-0000-4000-8000-000000000001',
      '91000000-0000-4000-8000-000000000002'
    )
  ), 'Visitors cannot read the active fixture tests.';

  v_denied := false;

  BEGIN
    INSERT INTO public.departments (
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    VALUES (
      '91000000-0000-4000-8000-000000000001',
      'anonymous-insert',
      'অননুমোদিত বিভাগ',
      'Unauthorized department'
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'Visitors can insert departments.';

  v_denied := false;

  BEGIN
    PERFORM report_id FROM public.broker_reports LIMIT 1;
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'Visitors can read private broker reports.';

  v_denied := false;

  BEGIN
    INSERT INTO public.broker_reports (
      hospital_id,
      category
    )
    VALUES (
      '91000000-0000-4000-8000-000000000001',
      'overcharging'
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'Visitors can bypass the reporting API.';
END;
$anonymous_tests$;

RESET ROLE;

SET LOCAL request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000002';

SET LOCAL request.jwt.claims =
  '{"role":"authenticated","sub":"99000000-0000-4000-8000-000000000002","aal":"aal2"}';

SET LOCAL ROLE authenticated;

DO $non_admin_tests$
DECLARE
  v_denied boolean := false;
BEGIN
  ASSERT current_user = 'authenticated',
    'Authenticated role was not selected.';

  ASSERT auth.uid() = '99000000-0000-4000-8000-000000000002'::uuid,
    'The simulated non-admin identity is incorrect.';

  ASSERT NOT sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000001'
  ), 'An ordinary user was recognized as a hospital admin.';

  ASSERT (
    SELECT count(*) = 0
    FROM public.broker_reports
  ), 'An ordinary user can read private reports.';

  ASSERT (
    SELECT count(*) = 0
    FROM public.hospital_admins
  ), 'An ordinary user can read other users admin memberships.';

  BEGIN
    INSERT INTO public.departments (
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    VALUES (
      '91000000-0000-4000-8000-000000000001',
      'non-admin-insert',
      'অননুমোদিত বিভাগ',
      'Unauthorized department'
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'An ordinary user can insert departments.';
END;
$non_admin_tests$;

RESET ROLE;

SET LOCAL request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000001';

SET LOCAL request.jwt.claims =
  '{"role":"authenticated","sub":"99000000-0000-4000-8000-000000000001","aal":"aal2"}';

SET LOCAL ROLE authenticated;

DO $admin_tests$
DECLARE
  v_rows bigint;
  v_denied boolean;
BEGIN
  ASSERT current_user = 'authenticated',
    'Admin checks are running under the wrong database role.';

  ASSERT auth.uid() = '99000000-0000-4000-8000-000000000001'::uuid,
    'The simulated admin identity is incorrect.';

  ASSERT sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000001'
  ), 'The admin cannot access their assigned hospital.';

  ASSERT NOT sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000002'
  ), 'The admin has access to another hospital.';

  ASSERT (
    SELECT count(*) = 1
    FROM public.hospital_admins
  ), 'The admin cannot read their own membership.';

  ASSERT (
    SELECT count(*) = 1
    FROM public.broker_reports
  ), 'Report visibility is not restricted to the assigned hospital.';

  BEGIN
    INSERT INTO public.departments (
      department_id,
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    VALUES (
      '92000000-0000-4000-8000-000000000003',
      '91000000-0000-4000-8000-000000000001',
      'admin-created-department',
      'অ্যাডমিন পরীক্ষামূলক বিভাগ',
      'Admin-created fixture department'
    );
    RAISE EXCEPTION 'Direct department insertion unexpectedly succeeded.';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE public.tests
    SET name_en = 'Direct update by assigned admin'
    WHERE test_id = '94000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Direct test update unexpectedly succeeded.';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE public.tests
    SET name_en = 'Unauthorized cross-hospital update'
    WHERE test_id = '94000000-0000-4000-8000-000000000002';
    RAISE EXCEPTION 'Direct cross-hospital test update unexpectedly succeeded.';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  v_denied := false;

  BEGIN
    UPDATE public.broker_reports
    SET status = 'reviewed'
    WHERE report_id = '96000000-0000-4000-8000-000000000001';
  EXCEPTION
    WHEN insufficient_privilege THEN v_denied := true;
  END;

  ASSERT v_denied, 'Direct report status updates must be revoked.';

  ASSERT public.set_staff_broker_report_status(
    '91000000-0000-4000-8000-000000000001',
    '96000000-0000-4000-8000-000000000001',
    'reviewed',
    0
  ) ->> 'status' = 'reviewed', 'The admin cannot update their own report status.';

  v_denied := false;

  BEGIN
    PERFORM public.set_staff_broker_report_status(
      '91000000-0000-4000-8000-000000000002',
      '96000000-0000-4000-8000-000000000002',
      'closed',
      0
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := SQLERRM = 'HOSPITAL_ACCESS_REQUIRED';
  END;

  ASSERT v_denied, 'The admin can update another hospital report.';

  v_denied := false;

  BEGIN
    INSERT INTO public.departments (
      hospital_id,
      slug,
      name_bn,
      name_en
    )
    VALUES (
      '91000000-0000-4000-8000-000000000002',
      'cross-hospital-insert',
      'অননুমোদিত বিভাগ',
      'Unauthorized department'
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'The admin can insert into another hospital.';

  v_denied := false;

  BEGIN
    INSERT INTO public.hospital_admins (
      hospital_id,
      user_id
    )
    VALUES (
      '91000000-0000-4000-8000-000000000002',
      '99000000-0000-4000-8000-000000000001'
    );
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'The admin can grant themselves another membership.';

  v_denied := false;

  BEGIN
    UPDATE public.tests
    SET hospital_id = '91000000-0000-4000-8000-000000000002'
    WHERE test_id = '94000000-0000-4000-8000-000000000001';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_denied := true;
  END;

  ASSERT v_denied, 'The admin can change a test hospital identifier.';

  BEGIN
    UPDATE public.departments
    SET name_en = 'Unauthorized direct update'
    WHERE department_id = '92000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Direct department update unexpectedly succeeded.';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    DELETE FROM public.departments
    WHERE department_id = '92000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Direct department deletion unexpectedly succeeded.';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;
END;
$admin_tests$;

RESET ROLE;

UPDATE public.hospitals
SET is_active = false
WHERE hospital_id = '91000000-0000-4000-8000-000000000001';

SET LOCAL request.jwt.claim.sub = '';
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SET LOCAL ROLE anon;

DO $inactive_hospital_tests$
BEGIN
  ASSERT current_user = 'anon', 'Anonymous role was not selected.';

  ASSERT (
    SELECT count(*) = 0
    FROM public.hospitals
    WHERE hospital_id = '91000000-0000-4000-8000-000000000001'
  ), 'Visitors can see an inactive hospital.';

  ASSERT (
    SELECT count(*) = 0
    FROM public.departments
    WHERE hospital_id = '91000000-0000-4000-8000-000000000001'
  ), 'Visitors can see an inactive hospital departments.';

  ASSERT (
    SELECT count(*) = 0
    FROM public.tests
    WHERE hospital_id = '91000000-0000-4000-8000-000000000001'
  ), 'Visitors can see an inactive hospital tests.';

  ASSERT (
    SELECT count(*) = 1
    FROM public.tests
    WHERE hospital_id = '91000000-0000-4000-8000-000000000002'
  ), 'Hiding one hospital also hid the other hospital.';
END;
$inactive_hospital_tests$;

RESET ROLE;

SET LOCAL request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000001';

SET LOCAL request.jwt.claims =
  '{"role":"authenticated","sub":"99000000-0000-4000-8000-000000000001","aal":"aal2"}';

SET LOCAL ROLE authenticated;

DO $inactive_hospital_admin_tests$
BEGIN
  ASSERT (
    SELECT count(*) = 1
    FROM public.hospitals
    WHERE hospital_id = '91000000-0000-4000-8000-000000000001'
  ), 'The assigned admin cannot read their inactive hospital.';

  ASSERT (
    SELECT count(*) = 1
    FROM public.tests
    WHERE hospital_id = '91000000-0000-4000-8000-000000000001'
  ), 'The assigned admin cannot read their inactive hospital test.';
END;
$inactive_hospital_admin_tests$;

RESET ROLE;

UPDATE public.hospital_admins
SET is_active = false
WHERE hospital_id = '91000000-0000-4000-8000-000000000001'
  AND user_id = '99000000-0000-4000-8000-000000000001';

SET LOCAL ROLE authenticated;

DO $revoked_admin_tests$
BEGIN
  ASSERT auth.uid() = '99000000-0000-4000-8000-000000000001'::uuid,
    'The admin identity changed unexpectedly.';

  ASSERT NOT sebapath_private.is_hospital_admin(
    '91000000-0000-4000-8000-000000000001'
  ), 'An inactive admin still passes the authorization check.';

  ASSERT (
    SELECT count(*) = 0
    FROM public.broker_reports
  ), 'A revoked admin can still read private reports.';

  BEGIN
    UPDATE public.tests
    SET name_en = 'Unauthorized revoked-admin update'
    WHERE test_id = '94000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'A revoked admin can still change hospital tests.';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;
END;
$revoked_admin_tests$;

RESET ROLE;

ROLLBACK;
