BEGIN;

SET LOCAL plpgsql.check_asserts = on;

DO $setup$
BEGIN
  ASSERT current_user = 'postgres',
    'Run this complete script as postgres.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.hospitals
    WHERE hospital_id = '10000000-0000-4000-8000-000000000001'
      AND is_demo
      AND is_active
  ), 'The active demonstration hospital must exist.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.tests
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
      AND is_active
  ), 'The active demonstration CBC test must exist.';
END;
$setup$;

INSERT INTO public.notices (
  notice_id,
  hospital_id,
  title_bn,
  title_en,
  message_bn,
  message_en,
  starts_at,
  ends_at,
  is_active
)
VALUES
  (
    '97000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'বর্তমান পরীক্ষামূলক নোটিশ',
    'Current fixture notice',
    'শুধু ডেটাবেস পরীক্ষার জন্য।',
    'Database testing only.',
    now() - interval '1 hour',
    now() + interval '1 hour',
    true
  ),
  (
    '97000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'ভবিষ্যৎ পরীক্ষামূলক নোটিশ',
    'Future fixture notice',
    'শুধু ডেটাবেস পরীক্ষার জন্য।',
    'Database testing only.',
    now() + interval '1 hour',
    now() + interval '2 hours',
    true
  ),
  (
    '97000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'মেয়াদোত্তীর্ণ পরীক্ষামূলক নোটিশ',
    'Expired fixture notice',
    'শুধু ডেটাবেস পরীক্ষার জন্য।',
    'Database testing only.',
    now() - interval '2 hours',
    now() - interval '1 hour',
    true
  ),
  (
    '97000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'নিষ্ক্রিয় পরীক্ষামূলক নোটিশ',
    'Inactive fixture notice',
    'শুধু ডেটাবেস পরীক্ষার জন্য।',
    'Database testing only.',
    now() - interval '1 hour',
    NULL,
    false
  );

SET LOCAL request.jwt.claim.sub = '';
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SET LOCAL ROLE anon;

DO $baseline_tests$
BEGIN
  ASSERT current_user = 'anon', 'Anonymous role was not selected.';

  ASSERT (
    SELECT count(*) = 1
    FROM public.notices
    WHERE notice_id IN (
      '97000000-0000-4000-8000-000000000001',
      '97000000-0000-4000-8000-000000000002',
      '97000000-0000-4000-8000-000000000003',
      '97000000-0000-4000-8000-000000000004'
    )
  ), 'Notice visibility does not respect dates and active status.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.notices
    WHERE notice_id = '97000000-0000-4000-8000-000000000001'
  ), 'The current notice is hidden.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.test_aliases
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'The baseline test aliases are missing.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.test_preparations
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'The baseline preparation instructions are missing.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.test_checklist_items
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'The baseline checklist links are missing.';
END;
$baseline_tests$;

RESET ROLE;

UPDATE public.tests
SET is_active = false
WHERE test_id = '40000000-0000-4000-8000-000000000001';

SET LOCAL ROLE anon;

DO $inactive_test_checks$
BEGIN
  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.tests
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'An inactive test is publicly visible.';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.test_aliases
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'An inactive test aliases remain publicly visible.';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.test_preparations
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'An inactive test preparations remain publicly visible.';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.test_checklist_items
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'An inactive test checklist links remain publicly visible.';
END;
$inactive_test_checks$;

RESET ROLE;

UPDATE public.tests
SET is_active = true
WHERE test_id = '40000000-0000-4000-8000-000000000001';

UPDATE public.checklist_items
SET is_active = false
WHERE item_id = '60000000-0000-4000-8000-000000000001';

SET LOCAL ROLE anon;

DO $inactive_item_checks$
BEGIN
  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.checklist_items
    WHERE item_id = '60000000-0000-4000-8000-000000000001'
  ), 'An inactive checklist item is publicly visible.';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.test_checklist_items
    WHERE item_id = '60000000-0000-4000-8000-000000000001'
  ), 'Links to an inactive checklist item remain publicly visible.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.tests
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'Hiding a checklist item incorrectly hid its test.';
END;
$inactive_item_checks$;

RESET ROLE;

UPDATE public.checklist_items
SET is_active = true
WHERE item_id = '60000000-0000-4000-8000-000000000001';

UPDATE public.departments
SET is_active = false
WHERE department_id = '20000000-0000-4000-8000-000000000001';

SET LOCAL ROLE anon;

DO $inactive_department_checks$
BEGIN
  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.departments
    WHERE department_id = '20000000-0000-4000-8000-000000000001'
  ), 'An inactive department is publicly visible.';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.tests
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'A test in an inactive department is publicly visible.';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.test_aliases
    WHERE test_id = '40000000-0000-4000-8000-000000000001'
  ), 'Aliases remain visible through an inactive department.';
END;
$inactive_department_checks$;

RESET ROLE;

UPDATE public.departments
SET is_active = true
WHERE department_id = '20000000-0000-4000-8000-000000000001';

UPDATE public.rooms
SET is_active = false
WHERE room_id = '30000000-0000-4000-8000-000000000001';

SET LOCAL ROLE anon;

DO $inactive_room_checks$
BEGIN
  ASSERT NOT EXISTS (
    SELECT 1
    FROM public.rooms
    WHERE room_id = '30000000-0000-4000-8000-000000000001'
  ), 'An inactive room is publicly visible.';

  ASSERT EXISTS (
    SELECT 1
    FROM public.rooms
    WHERE room_id = '30000000-0000-4000-8000-000000000002'
  ), 'Hiding one room incorrectly hid another room.';
END;
$inactive_room_checks$;

RESET ROLE;

UPDATE public.rooms
SET is_active = true
WHERE room_id = '30000000-0000-4000-8000-000000000001';

UPDATE public.hospitals
SET is_active = false
WHERE hospital_id = '10000000-0000-4000-8000-000000000001';

SET LOCAL ROLE anon;

DO $inactive_hospital_checks$
DECLARE
  v_table text;
  v_count bigint;
BEGIN
  ASSERT current_user = 'anon', 'Anonymous role was not selected.';

  FOREACH v_table IN ARRAY ARRAY[
    'hospitals',
    'departments',
    'rooms',
    'tests',
    'test_aliases',
    'test_preparations',
    'checklist_items',
    'test_checklist_items',
    'notices'
  ]
  LOOP
    EXECUTE format(
      'SELECT count(*) FROM public.%I WHERE hospital_id = $1',
      v_table
    )
    INTO v_count
    USING '10000000-0000-4000-8000-000000000001'::uuid;

    ASSERT v_count = 0,
      format('Inactive hospital records remain visible in %s.', v_table);
  END LOOP;
END;
$inactive_hospital_checks$;

RESET ROLE;

ROLLBACK;