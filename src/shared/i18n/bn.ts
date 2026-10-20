import type { Messages } from '@/shared/i18n/types';

export const bn = {
  metadata: {
    title: 'সেবাপথ',
    description: 'সরকারি হাসপাতালে পরীক্ষার তথ্য ও যাতায়াত নির্দেশনার ওয়েব অ্যাপ।',
  },
  setup: {
    brand: 'সেবাপথ',
    heading: 'প্রকল্পের প্রাথমিক সেটআপ',
    description: 'বাংলা-প্রথম, মোবাইল উপযোগী ওয়েব অ্যাপের ভিত্তি তৈরি হচ্ছে।',
    status: 'পর্যায় ০: সেটআপ যাচাই',
    notice: 'এটি উন্নয়ন সংস্করণ। এখানে যাচাইকৃত হাসপাতালের তথ্য বা চিকিৎসা নির্দেশনা নেই।',
    privacy: 'এই পৃষ্ঠায় রোগীর কোনো ব্যক্তিগত তথ্য সংগ্রহ করা হয় না।',
  },
} as const satisfies Messages;
