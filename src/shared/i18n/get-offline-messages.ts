import type { Locale } from './types';

const messages = {
  bn: {
    title: 'ইন্টারনেট সংযোগ নেই',
    description:
      'এই পাতাটি আগে খোলা হয়নি, তাই সংযোগ ছাড়া দেখানো যাচ্ছে না। আগে খোলা পাতাগুলো সংযোগ ছাড়াও খোলা যায়।',
    retry: 'আবার চেষ্টা করুন',
    home: 'হাসপাতালের তালিকায় যান',
  },
  en: {
    title: 'You are offline',
    description:
      'This page was not opened before, so it cannot be shown without a connection. Pages you opened earlier still open offline.',
    retry: 'Try again',
    home: 'Go to the hospital list',
  },
} as const;

export function getOfflineMessages(locale: Locale) {
  return messages[locale];
}
