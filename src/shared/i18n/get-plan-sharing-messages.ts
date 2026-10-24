import type { Locale } from './types';

const en = {
  title: 'Share this plan',
  description:
    'Create a link containing the hospital and selected test IDs. Packing ticks are not included.',
  privacy:
    'Anyone with the link can see the selected tests. Share it only with people you trust. Opening the plan requests test information from the server.',
  create: 'Create sharing link',
  copy: 'Copy link',
  copying: 'Copying…',
  copied: 'Link copied.',
  copyFailed: 'Could not copy automatically. Select and copy the link below.',
  linkLabel: 'Plan sharing link',
  unavailable: 'Sharing supports between 1 and 20 selected tests from one hospital.',
};

const bn: typeof en = {
  title: 'পরিকল্পনা শেয়ার করুন',
  description:
    'হাসপাতাল ও নির্বাচিত পরীক্ষার আইডি দিয়ে একটি লিংক তৈরি করুন। জিনিসপত্রের টিক চিহ্ন এতে থাকবে না।',
  privacy:
    'লিংকটি যার কাছে থাকবে, তিনি নির্বাচিত পরীক্ষাগুলো দেখতে পারবেন। শুধু বিশ্বস্ত ব্যক্তিদের সঙ্গে শেয়ার করুন। পরিকল্পনা খুললে সার্ভার থেকে পরীক্ষার তথ্য আনা হবে।',
  create: 'শেয়ার করার লিংক তৈরি করুন',
  copy: 'লিংক কপি করুন',
  copying: 'কপি হচ্ছে…',
  copied: 'লিংক কপি হয়েছে।',
  copyFailed: 'স্বয়ংক্রিয়ভাবে কপি করা যায়নি। নিচের লিংকটি নির্বাচন করে কপি করুন।',
  linkLabel: 'পরিকল্পনা শেয়ার করার লিংক',
  unavailable: 'শেয়ার করার জন্য একই হাসপাতালের ১ থেকে ২০টি পরীক্ষা নির্বাচন করতে হবে।',
};

export function getPlanSharingMessages(locale: Locale) {
  return locale === 'bn' ? bn : en;
}
