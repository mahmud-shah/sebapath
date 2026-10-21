-- Development demonstration data, not verified hospital instructions.

begin;

do $$
begin
  if exists (
    select 1
    from public.hospitals
  ) then
    raise exception
      'Seed expects an empty hospitals table. Stop and inspect existing data.';
  end if;
end;
$$;

insert into public.hospitals (
  hospital_id,
  slug,
  name_bn,
  name_en,
  is_demo,
  is_active
)
values (
  '10000000-0000-4000-8000-000000000001',
  'dhaka-medical-college-hospital',
  'ঢাকা মেডিকেল কলেজ হাসপাতাল — ডেমো',
  'Dhaka Medical College Hospital — Demo',
  true,
  true
);

insert into public.departments (
  department_id,
  hospital_id,
  slug,
  name_bn,
  name_en
)
values
(
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'demo-pathology',
  'ডেমো প্যাথলজি বিভাগ',
  'Demo Pathology Department'
),
(
  '20000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'demo-cardiology',
  'ডেমো কার্ডিওলজি বিভাগ',
  'Demo Cardiology Department'
),
(
  '20000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000001',
  'demo-radiology',
  'ডেমো রেডিওলজি বিভাগ',
  'Demo Radiology Department'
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
  room_number,
  directions_bn,
  directions_en
)
values
(
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'demo-pathology-room',
  'ডেমো নমুনা সংগ্রহ কক্ষ',
  'Demo Sample Collection Room',
  'ডেমো ভবন এ',
  'Demo Building A',
  0,
  'ডেমো নিচতলা',
  'Demo Ground Floor',
  'DEMO-101',
  'ডেমো প্রবেশপথ → ডেমো ভবন এ → ডেমো নিচতলা → DEMO-101। এটি বাস্তব পথনির্দেশ নয়।',
  'Demo entrance → Demo Building A → Demo Ground Floor → DEMO-101. This is not a real hospital route.'
),
(
  '30000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  'demo-cardiology-room',
  'ডেমো ইসিজি কক্ষ',
  'Demo ECG Room',
  'ডেমো ভবন এ',
  'Demo Building A',
  2,
  'ডেমো দ্বিতীয় তলা',
  'Demo Level 2',
  'DEMO-201',
  'ডেমো প্রবেশপথ → ডেমো ভবন এ → ডেমো দ্বিতীয় তলা → DEMO-201। এটি বাস্তব পথনির্দেশ নয়।',
  'Demo entrance → Demo Building A → Demo Level 2 → DEMO-201. This is not a real hospital route.'
),
(
  '30000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000003',
  'demo-radiology-room',
  'ডেমো ইমেজিং কক্ষ',
  'Demo Imaging Room',
  'ডেমো ভবন বি',
  'Demo Building B',
  1,
  'ডেমো প্রথম তলা',
  'Demo Level 1',
  'DEMO-301',
  'ডেমো প্রবেশপথ → ডেমো ভবন বি → ডেমো প্রথম তলা → DEMO-301। এটি বাস্তব পথনির্দেশ নয়।',
  'Demo entrance → Demo Building B → Demo Level 1 → DEMO-301. This is not a real hospital route.'
),
(
  '30000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000001',
  null,
  'demo-payment-counter',
  'ডেমো পেমেন্ট কাউন্টার',
  'Demo Payment Counter',
  'ডেমো ভবন এ',
  'Demo Building A',
  0,
  'ডেমো নিচতলা',
  'Demo Ground Floor',
  'DEMO-PAY',
  'ডেমো প্রবেশপথ → ডেমো ভবন এ → ডেমো নিচতলা → DEMO-PAY। এটি বাস্তব পেমেন্ট নির্দেশনা নয়।',
  'Demo entrance → Demo Building A → Demo Ground Floor → DEMO-PAY. This is not a real payment instruction.'
);

with test_data (
  test_id,
  department_id,
  room_id,
  slug,
  name_bn,
  name_en
) as (
  values
  (
    '40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    'cbc',
    'সিবিসি — ডেমো',
    'Complete Blood Count — Demo'
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002',
    'ecg',
    'ইসিজি — ডেমো',
    'ECG — Demo'
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    'chest-xray',
    'বুকের এক্স-রে — ডেমো',
    'Chest X-ray — Demo'
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    'abdominal-ultrasound',
    'পেটের আল্ট্রাসনোগ্রাম — ডেমো',
    'Abdominal Ultrasound — Demo'
  ),
  (
    '40000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    'ct-head',
    'মাথার সিটি স্ক্যান — ডেমো',
    'CT Head — Demo'
  ),
  (
    '40000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    'mri-brain',
    'মস্তিষ্কের এমআরআই — ডেমো',
    'MRI Brain — Demo'
  )
)
insert into public.tests (
  test_id,
  hospital_id,
  department_id,
  room_id,
  payment_room_id,
  slug,
  name_bn,
  name_en,
  explanation_bn,
  explanation_en
)
select
  test_id::uuid,
  '10000000-0000-4000-8000-000000000001'::uuid,
  department_id::uuid,
  room_id::uuid,
  '30000000-0000-4000-8000-000000000004'::uuid,
  slug,
  name_bn,
  name_en,
  'এই রেকর্ডটি ' || name_bn ||
    ' পরীক্ষার অনুসন্ধান ও চেকলিস্ট প্রদর্শনের জন্য তৈরি। হাসপাতালের প্রকৃত সেবাতথ্য যাচাই করা হয়নি। এটি চিকিৎসা নির্দেশনা নয়।',
  'This record demonstrates search and checklist features for ' ||
    name_en ||
    '. Actual hospital service information has not been verified. This is not medical guidance.'
from test_data;

with alias_data (
  test_slug,
  alias,
  language
) as (
  values
    ('cbc', 'cbc', 'en'),
    ('cbc', 'সিবিসি', 'bn'),
    ('cbc', 'rokter cbc', 'banglish'),
    ('ecg', 'ecg', 'en'),
    ('ecg', 'ইসিজি', 'bn'),
    ('ecg', 'heart er ecg', 'banglish'),
    ('chest-xray', 'xray', 'en'),
    ('chest-xray', 'এক্স-রে', 'bn'),
    ('chest-xray', 'buker xray', 'banglish'),
    ('abdominal-ultrasound', 'usg', 'en'),
    ('abdominal-ultrasound', 'আল্ট্রাসনোগ্রাম', 'bn'),
    ('abdominal-ultrasound', 'peter usg', 'banglish'),
    ('ct-head', 'ct scan', 'en'),
    ('ct-head', 'সিটি স্ক্যান', 'bn'),
    ('ct-head', 'mathar ct', 'banglish'),
    ('mri-brain', 'mri', 'en'),
    ('mri-brain', 'এমআরআই', 'bn'),
    ('mri-brain', 'mathar mri', 'banglish')
)
insert into public.test_aliases (
  hospital_id,
  test_id,
  alias,
  language
)
select
  test.hospital_id,
  test.test_id,
  alias_data.alias,
  alias_data.language
from alias_data
join public.tests as test
  on test.slug = alias_data.test_slug
where test.hospital_id =
  '10000000-0000-4000-8000-000000000001'::uuid;

insert into public.test_preparations (
  hospital_id,
  test_id,
  instruction_bn,
  instruction_en,
  display_order
)
select
  hospital_id,
  test_id,
  'এটি ডেমো তথ্য। পরীক্ষার প্রকৃত প্রস্তুতি হাসপাতালের বিভাগ থেকে নিশ্চিত করুন।',
  'This is demonstration data. Obtain the actual preparation instructions from the hospital department.',
  1
from public.tests
where hospital_id =
  '10000000-0000-4000-8000-000000000001'::uuid;

insert into public.checklist_items (
  item_id,
  hospital_id,
  slug,
  name_bn,
  name_en,
  description_bn,
  description_en
)
values
(
  '60000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'demo-prescription',
  'প্রেসক্রিপশন — ডেমো',
  'Prescription — Demo',
  'চেকলিস্ট একত্র করার নমুনা উপকরণ। হাসপাতালের প্রকৃত প্রয়োজনীয় কাগজপত্র যাচাই করা হয়নি।',
  'Sample item for checklist merging. Actual hospital document requirements have not been verified.'
),
(
  '60000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'demo-previous-reports',
  'আগের রিপোর্ট — ডেমো',
  'Previous Reports — Demo',
  'একাধিক পরীক্ষায় একই উপকরণ একবার দেখানোর জন্য ডেমো রেকর্ড।',
  'Demonstration item for showing a shared requirement only once across several tests.'
);

insert into public.test_checklist_items (
  hospital_id,
  test_id,
  item_id
)
select
  test.hospital_id,
  test.test_id,
  item.item_id
from public.tests as test
join public.checklist_items as item
  on item.hospital_id = test.hospital_id
where test.hospital_id =
  '10000000-0000-4000-8000-000000000001'::uuid
  and (
    item.slug = 'demo-prescription'
    or (
      item.slug = 'demo-previous-reports'
      and test.slug in (
        'chest-xray',
        'abdominal-ultrasound',
        'ct-head',
        'mri-brain'
      )
    )
  );

insert into public.notices (
  notice_id,
  hospital_id,
  title_bn,
  title_en,
  message_bn,
  message_en,
  notice_type
)
values (
  '70000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'ডেমো তথ্য — বাস্তব হাসপাতালে অনুসরণ করবেন না',
  'Demonstration data — not for real hospital navigation',
  'এই হাসপাতালের পরীক্ষার রেকর্ড, বিভাগ, কক্ষ, পথনির্দেশ ও চেকলিস্ট সফটওয়্যার পরীক্ষার জন্য তৈরি। বাস্তব অবস্থান, ফি, সময়সূচি, প্রস্তুতি ও প্রয়োজনীয় কাগজপত্র সংশ্লিষ্ট হাসপাতাল থেকে যাচাই করতে হবে।',
  'The test records, departments, rooms, directions and checklists in this dataset are for software testing. Actual locations, fees, schedules, preparation and document requirements must be verified with the hospital.',
  'general'
);

commit;