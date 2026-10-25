import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'দুই ধাপে নিরাপত্তা যাচাই',
    description:
      'এই অ্যাকাউন্টের জন্য একটি অথেনটিকেটর অ্যাপ সেটআপ করুন। এরপর অ্যাপের কোড দিয়ে সেটআপ নিশ্চিত করতে হবে।',
    start: 'অথেনটিকেটর সেটআপ শুরু করুন',
    pending: 'সেটআপ তৈরি হচ্ছে…',
    errorTitle: 'সেটআপ সম্পন্ন হয়নি',
    unavailable:
      'সেটআপের ফলাফল নিশ্চিত করা যায়নি। আবার শুরু করার আগে অ্যাকাউন্টের বর্তমান অবস্থা পরীক্ষা করুন।',
    rateLimited:
      'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে অ্যাকাউন্টের অবস্থা আবার পরীক্ষা করুন।',
    signedOut: 'আপনার সেশন পাওয়া যায়নি। আবার সাইন ইন করুন।',
    existing:
      'এই অ্যাকাউন্টে ইতিমধ্যে একটি অথেনটিকেটর আছে। পরবর্তী ধাপে যেতে বর্তমান অবস্থা পরীক্ষা করুন।',
    unfinished: 'আগের একটি সেটআপ অসম্পূর্ণ আছে। সেটি চালিয়ে যেতে বর্তমান অবস্থা পরীক্ষা করুন।',
    checkState: 'বর্তমান অবস্থা পরীক্ষা করুন',
    verifiedTitle: 'অথেনটিকেটর যাচাই সম্পন্ন',
    verifiedDescription: 'এরপর আপনার প্রশাসনিক অনুমতি পরীক্ষা করা হবে।',
  },
  en: {
    heading: 'Two-step security verification',
    description:
      'Set up an authenticator app for this account. You will then confirm setup using a code from the app.',
    start: 'Start authenticator setup',
    pending: 'Creating setup…',
    errorTitle: 'Setup incomplete',
    unavailable:
      'The setup result could not be confirmed. Check the current account state before starting again.',
    rateLimited: 'Too many attempts. Wait a while before checking the account state again.',
    signedOut: 'Your session could not be found. Sign in again.',
    existing: 'This account already has an authenticator. Check the current state to continue.',
    unfinished: 'An earlier setup is unfinished. Check the current state to continue it.',
    checkState: 'Check current state',
    verifiedTitle: 'Authenticator verification complete',
    verifiedDescription: 'Your administrative permissions will be checked next.',
  },
} as const;

export function getStaffEnrollmentMessages(locale: Locale) {
  return messages[locale];
}
