import type { Locale } from './types';

const en = {
  title: 'Items to bring',
  description: 'Shared items are listed once. Tick an item after packing it.',
  loading: 'Loading the combined checklist…',
  error: 'The checklist could not be loaded.',
  retry: 'Reload checklist',
  incomplete:
    'Some selected tests have missing, conflicting, or unavailable item information. This list may be incomplete.',
  empty: 'No usable item information is available. Check the test details or contact the hospital.',
  packed: 'Listed items packed:',
  neededFor: 'Required for:',
  temporary:
    'Packing ticks reset when you leave this page, reload the checklist, or change your selection.',
};

const bn: typeof en = {
  title: 'সঙ্গে নেওয়ার জিনিসপত্র',
  description: 'একই জিনিস একবার দেখানো হয়েছে। ব্যাগে নেওয়ার পর জিনিসটিতে টিক দিন।',
  loading: 'সম্মিলিত তালিকা আনা হচ্ছে…',
  error: 'জিনিসপত্রের তালিকা আনা যায়নি।',
  retry: 'তালিকা আবার আনুন',
  incomplete:
    'কিছু নির্বাচিত পরীক্ষার জিনিসপত্রের তথ্য নেই, পরস্পর মেলে না অথবা আনা যায়নি। এই তালিকা অসম্পূর্ণ হতে পারে।',
  empty:
    'জিনিসপত্রের ব্যবহারযোগ্য তথ্য পাওয়া যায়নি। পরীক্ষার বিস্তারিত দেখুন অথবা হাসপাতালের সঙ্গে যোগাযোগ করুন।',
  packed: 'তালিকা থেকে ব্যাগে নেওয়া হয়েছে:',
  neededFor: 'যে পরীক্ষার জন্য প্রয়োজন:',
  temporary: 'এই পৃষ্ঠা ছাড়লে, তালিকা আবার আনলে অথবা পরীক্ষা নির্বাচন বদলালে টিকগুলো মুছে যাবে।',
};

export function getPlanChecklistMessages(locale: Locale) {
  return locale === 'bn' ? bn : en;
}
