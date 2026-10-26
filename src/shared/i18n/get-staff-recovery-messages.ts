import type { Locale } from './types';

const messages = {
  bn: {
    restart: 'অসম্পূর্ণ সেটআপ বাতিল করুন',
    title: 'এই অসম্পূর্ণ সেটআপ বাতিল করবেন?',
    description:
      'নির্বাচিত অসম্পূর্ণ সেটআপটি সরানো হবে। এটি আগে অথেনটিকেটর অ্যাপে যোগ করে থাকলে, সেই এন্ট্রির কোড আর কাজ করবে না। এরপর নতুন সেটআপ শুরু করতে পারবেন।',
    confirm: 'হ্যাঁ, এই সেটআপ বাতিল করুন',
    cancel: 'ফিরে যান',
    pendingTitle: 'অসম্পূর্ণ সেটআপ বাতিল করা হচ্ছে',
    pendingDescription: 'অ্যাকাউন্টের বর্তমান অবস্থা যাচাই করা হচ্ছে।',
    removedTitle: 'অসম্পূর্ণ সেটআপ বাতিল হয়েছে',
    removedDescription: 'নতুন সেটআপ শুরু করতে অ্যাকাউন্টের বর্তমান অবস্থা পরীক্ষা করুন।',
    errorTitle: 'সেটআপের অবস্থা আবার পরীক্ষা করুন',
    stateChanged:
      'অ্যাকাউন্ট বা অথেনটিকেটরের অবস্থা বদলে গেছে। পরবর্তী পদক্ষেপের আগে বর্তমান অবস্থা পরীক্ষা করুন।',
    rateLimited: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে বর্তমান অবস্থা পরীক্ষা করুন।',
    unavailable:
      'সেটআপ বাতিল হয়েছে কি না নিশ্চিত করা যায়নি। আবার চেষ্টা করার আগে বর্তমান অবস্থা পরীক্ষা করুন।',
    checkState: 'বর্তমান অবস্থা পরীক্ষা করুন',
  },
  en: {
    restart: 'Discard unfinished setup',
    title: 'Discard this unfinished setup?',
    description:
      'The selected unfinished setup will be removed. If you already added it to your authenticator app, codes from that entry will stop working. You can then start a new setup.',
    confirm: 'Yes, discard this setup',
    cancel: 'Go back',
    pendingTitle: 'Discarding unfinished setup',
    pendingDescription: 'Checking the current account state.',
    removedTitle: 'Unfinished setup discarded',
    removedDescription: 'Check the current account state to begin a new setup.',
    errorTitle: 'Check the setup state again',
    stateChanged:
      'The account or authenticator state has changed. Check the current state before continuing.',
    rateLimited: 'Too many attempts were made. Wait a little before checking the current state.',
    unavailable:
      'We could not confirm whether the setup was removed. Check the current state before trying again.',
    checkState: 'Check current state',
  },
} as const;

export function getStaffRecoveryMessages(locale: Locale) {
  return messages[locale];
}
