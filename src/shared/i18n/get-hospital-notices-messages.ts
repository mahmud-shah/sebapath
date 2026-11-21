import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'হাসপাতালের নোটিশ',
    testNotices: 'এই পরীক্ষার নোটিশ',
    unavailable:
      'এখন হাসপাতালের নোটিশ দেখানো যাচ্ছে না। যাওয়ার আগে হাসপাতাল থেকে সেবার অবস্থা নিশ্চিত হয়ে নিন।',
    until: 'চলবে',
    general: 'সাধারণ নোটিশ',
    service_unavailable: 'সেবা বন্ধ',
    schedule_change: 'সময়সূচি পরিবর্তন',
    relocation: 'স্থান পরিবর্তন',
  },
  en: {
    heading: 'Hospital notices',
    testNotices: 'Notices for this test',
    unavailable:
      'Hospital notices cannot be shown right now. Confirm the service status with the hospital before you go.',
    until: 'Until',
    general: 'General notice',
    service_unavailable: 'Service unavailable',
    schedule_change: 'Schedule change',
    relocation: 'Relocation',
  },
} as const;

export function getHospitalNoticesMessages(locale: Locale) {
  return messages[locale];
}
