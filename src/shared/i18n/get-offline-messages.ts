import type { Locale } from './types';

const messages = {
  bn: {
    title: 'ইন্টারনেট সংযোগ নেই',
    description:
      'এই পাতাটি আগে খোলা হয়নি, তাই সংযোগ ছাড়া দেখানো যাচ্ছে না। আগে খোলা পাতাগুলো সংযোগ ছাড়াও খোলা যায়।',
    retry: 'আবার চেষ্টা করুন',
    home: 'হাসপাতালের তালিকায় যান',
    noticeTitle: 'আপনি অফলাইনে আছেন।',
    noConnectionTitle: 'সেবাপথের সাথে সংযোগ পাওয়া যাচ্ছে না।',
    noticeDescription: 'আগে সংরক্ষিত তথ্য দেখানো হচ্ছে। দাম, সময় ও নোটিশ এর পরে বদলে থাকতে পারে।',
    savedAt: 'সংরক্ষণের সময়:',
  },
  en: {
    title: 'You are offline',
    description:
      'This page was not opened before, so it cannot be shown without a connection. Pages you opened earlier still open offline.',
    retry: 'Try again',
    home: 'Go to the hospital list',
    noticeTitle: 'You are offline.',
    noConnectionTitle: 'Sebapath cannot be reached.',
    noticeDescription:
      'Information saved earlier is shown. Prices, times and notices may have changed since.',
    savedAt: 'Saved:',
  },
} as const;

export function getOfflineMessages(locale: Locale) {
  return messages[locale];
}
