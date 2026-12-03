import type { Locale } from './types';

const en = {
  title: 'Your test plan',
  description: 'Review your selected tests before your hospital visit.',
  viewPlan: 'View plan',
  directory: 'Browse hospital tests',
  home: 'Choose a hospital',
  emptyTitle: 'No tests selected',
  emptyDescription: 'Add tests from a hospital directory to build your plan.',
  loading: 'Loading test information…',
  unavailable: 'This test could not be loaded.',
  unavailableDescription:
    'It may be unavailable, or the connection may have failed. Retry or remove it from your plan.',
  retry: 'Try again',
  remove: 'Remove from plan',
  details: 'View test details',
  item: 'Selected test',
  temporary:
    'Your selection stays in this browser tab, even after a refresh or without internet. Closing the tab clears it.',
};

const bn: typeof en = {
  title: 'আপনার পরীক্ষার পরিকল্পনা',
  description: 'হাসপাতালে যাওয়ার আগে নির্বাচিত পরীক্ষাগুলো দেখে নিন।',
  viewPlan: 'পরিকল্পনা দেখুন',
  directory: 'হাসপাতালের পরীক্ষার তালিকা দেখুন',
  home: 'হাসপাতাল নির্বাচন করুন',
  emptyTitle: 'কোনো পরীক্ষা নির্বাচিত নেই',
  emptyDescription: 'পরিকল্পনা তৈরি করতে হাসপাতালের পরীক্ষার তালিকা থেকে পরীক্ষা যোগ করুন।',
  loading: 'পরীক্ষার তথ্য আনা হচ্ছে…',
  unavailable: 'এই পরীক্ষার তথ্য আনা যায়নি।',
  unavailableDescription:
    'পরীক্ষাটি অনুপলব্ধ হতে পারে অথবা সংযোগে সমস্যা হতে পারে। আবার চেষ্টা করুন বা পরিকল্পনা থেকে সরান।',
  retry: 'আবার চেষ্টা করুন',
  remove: 'পরিকল্পনা থেকে সরান',
  details: 'পরীক্ষার বিস্তারিত দেখুন',
  item: 'নির্বাচিত পরীক্ষা',
  temporary:
    'এই ব্রাউজার ট্যাবে আপনার নির্বাচন থাকবে, পৃষ্ঠা রিফ্রেশ করলে বা ইন্টারনেট না থাকলেও। ট্যাব বন্ধ করলে নির্বাচন মুছে যাবে।',
};

export function getPlanPageMessages(locale: Locale) {
  return locale === 'bn' ? bn : en;
}
