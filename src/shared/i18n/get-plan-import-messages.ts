import type { Locale } from './types';

const en = {
  title: 'Review shared plan',
  description:
    'Review the selected tests before using this plan. Your current selection stays unchanged until you confirm.',
  loading: 'Checking the shared tests…',
  invalid: 'This sharing link is invalid or unsupported.',
  unavailable:
    'Could not verify every test in this plan. Your current selection has not changed. Try again or ask for a new link.',
  replacement: 'Confirming replaces your current test selection with the tests shown below.',
  temporary:
    'The imported selection stays in this browser tab until you close it. Keep the original sharing link to open the plan elsewhere.',
  confirm: 'Use this plan',
  cancel: 'Dismiss shared plan',
  retry: 'Try again',
};

const bn: typeof en = {
  title: 'শেয়ার করা পরিকল্পনা দেখুন',
  description:
    'পরিকল্পনাটি ব্যবহারের আগে নির্বাচিত পরীক্ষাগুলো দেখুন। নিশ্চিত না করা পর্যন্ত আপনার বর্তমান নির্বাচন অপরিবর্তিত থাকবে।',
  loading: 'শেয়ার করা পরীক্ষাগুলো যাচাই করা হচ্ছে…',
  invalid: 'শেয়ার করার লিংকটি সঠিক নয় অথবা সমর্থিত নয়।',
  unavailable:
    'পরিকল্পনার সব পরীক্ষা যাচাই করা যায়নি। আপনার বর্তমান নির্বাচন পরিবর্তন হয়নি। আবার চেষ্টা করুন অথবা নতুন লিংক চাইুন।',
  replacement:
    'নিশ্চিত করলে আপনার বর্তমান পরীক্ষার নির্বাচনের জায়গায় নিচে দেখানো পরীক্ষাগুলো যুক্ত হবে।',
  temporary:
    'ট্যাব বন্ধ না করা পর্যন্ত এই ব্রাউজার ট্যাবে পরীক্ষার নির্বাচন থাকবে। অন্য কোথাও পরিকল্পনাটি খুলতে মূল শেয়ার করা লিংকটি সংরক্ষণ করুন।',
  confirm: 'এই পরিকল্পনা ব্যবহার করুন',
  cancel: 'শেয়ার করা পরিকল্পনা বাদ দিন',
  retry: 'আবার চেষ্টা করুন',
};

export function getPlanImportMessages(locale: Locale) {
  return locale === 'bn' ? bn : en;
}
