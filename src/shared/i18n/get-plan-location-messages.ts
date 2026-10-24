import type { Locale } from './types';

const en = {
  title: 'Tests by location',
  description:
    'Tests assigned to the same room appear together. Groups follow your selection order.',
  limitation:
    'This is not a recommended visiting sequence. Check each test’s timings, preparation and appointment requirements before your visit.',
  loading: 'Loading test locations…',
  error: 'Could not load test locations.',
  retry: 'Reload locations',
  partial: 'Some selected tests could not be loaded. The location list is incomplete.',
  demo: 'Demonstration data: do not use these locations for a real hospital visit.',
  room: 'Assigned room',
  building: 'Building',
  floor: 'Floor',
  roomNumber: 'Room number',
  directions: 'Directions',
  unknown: 'Information unavailable',
  missing: 'Location unavailable',
  missingDescription:
    'Room details are unavailable for these tests. Open their details or confirm the location with the hospital.',
  conflict:
    'The available records disagree about this room. Open the test details and confirm the location with the hospital.',
};

const bn: typeof en = {
  title: 'স্থান অনুযায়ী পরীক্ষা',
  description:
    'একই কক্ষে নির্ধারিত পরীক্ষাগুলো একসঙ্গে দেখানো হয়েছে। আপনার নির্বাচনের ক্রম অনুযায়ী কক্ষগুলো সাজানো হয়েছে।',
  limitation:
    'এটি কোন পরীক্ষার জন্য আগে যেতে হবে তার পরামর্শ নয়। যাওয়ার আগে প্রতিটি পরীক্ষার সময়, প্রস্তুতি ও অ্যাপয়েন্টমেন্টের প্রয়োজনীয়তা দেখুন।',
  loading: 'পরীক্ষার স্থান লোড হচ্ছে…',
  error: 'পরীক্ষার স্থান লোড করা যায়নি।',
  retry: 'স্থান আবার লোড করুন',
  partial: 'কিছু নির্বাচিত পরীক্ষার তথ্য লোড করা যায়নি। স্থানের তালিকাটি অসম্পূর্ণ।',
  demo: 'ডেমো তথ্য: বাস্তবে হাসপাতালে যাওয়ার জন্য এই স্থানগুলোর তথ্য ব্যবহার করবেন না।',
  room: 'নির্ধারিত কক্ষ',
  building: 'ভবন',
  floor: 'তলা',
  roomNumber: 'কক্ষ নম্বর',
  directions: 'যাওয়ার নির্দেশনা',
  unknown: 'তথ্য পাওয়া যায়নি',
  missing: 'স্থানের তথ্য পাওয়া যায়নি',
  missingDescription:
    'এই পরীক্ষাগুলোর কক্ষের বিস্তারিত তথ্য পাওয়া যায়নি। পরীক্ষার বিস্তারিত দেখুন অথবা হাসপাতালের সঙ্গে যোগাযোগ করে স্থান নিশ্চিত করুন।',
  conflict:
    'এই কক্ষ সম্পর্কে পাওয়া তথ্যগুলোতে অমিল রয়েছে। পরীক্ষার বিস্তারিত দেখুন এবং হাসপাতালের সঙ্গে যোগাযোগ করে স্থান নিশ্চিত করুন।',
};

export function getPlanLocationMessages(locale: Locale) {
  return locale === 'bn' ? bn : en;
}
