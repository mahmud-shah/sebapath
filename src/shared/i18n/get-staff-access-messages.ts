import type { Locale } from './types';

const messages = {
  bn: {
    loadingTitle: 'প্রবেশাধিকার যাচাই হচ্ছে',
    loadingDescription: 'আপনার অ্যাকাউন্টের প্রশাসনিক অনুমতি যাচাই করা হচ্ছে।',
    noneTitle: 'প্রশাসনিক প্রবেশাধিকার নেই',
    noneDescription:
      'আপনার পরিচয় যাচাই হয়েছে, তবে এই অ্যাকাউন্টে কোনো প্রশাসনিক দায়িত্ব দেওয়া নেই। প্রয়োজন হলে অ্যাকাউন্ট পরিচালনাকারীর সঙ্গে যোগাযোগ করুন।',
    hospitalTitle: 'হাসপাতাল প্রশাসকের প্রবেশাধিকার',
    hospitalDescription: 'আপনার নির্ধারিত হাসপাতালগুলোর প্রশাসনিক প্রবেশাধিকার নিশ্চিত হয়েছে।',
    hospitalCount: 'নির্ধারিত হাসপাতালের সংখ্যা:',
    superTitle: 'সুপার অ্যাডমিন প্রবেশাধিকার',
    superDescription: 'আপনার সুপার অ্যাডমিন প্রবেশাধিকার নিশ্চিত হয়েছে।',
    sessionTitle: 'আবার সাইন ইন করুন',
    sessionDescription: 'আপনার সাইন-ইন সেশন আর সক্রিয় নেই। অ্যাকাউন্টের অবস্থা আবার পরীক্ষা করুন।',
    mfaTitle: 'দুই ধাপের যাচাই প্রয়োজন',
    mfaDescription: 'এগিয়ে যেতে অ্যাকাউন্টের অবস্থা পরীক্ষা করে অথেনটিকেটর কোড দিয়ে যাচাই করুন।',
    accountTitle: 'এই অ্যাকাউন্ট দিয়ে প্রবেশ করা যাচ্ছে না',
    accountDescription: 'সহায়তার জন্য অ্যাকাউন্ট পরিচালনাকারীর সঙ্গে যোগাযোগ করুন।',
    unavailableTitle: 'প্রবেশাধিকার যাচাই করা যায়নি',
    unavailableDescription: 'এই মুহূর্তে অনুমতি নিশ্চিত করা যাচ্ছে না। আবার চেষ্টা করুন।',
    checkAgain: 'আবার পরীক্ষা করুন',
  },
  en: {
    loadingTitle: 'Checking your access',
    loadingDescription: 'Checking the administrative permissions assigned to your account.',
    noneTitle: 'No administrative access',
    noneDescription:
      'Your identity is verified, but this account has no administrative assignment. Contact the person managing your account if you need access.',
    hospitalTitle: 'Hospital administrator access',
    hospitalDescription: 'Administrative access to your assigned hospitals is confirmed.',
    hospitalCount: 'Assigned hospitals:',
    superTitle: 'Super administrator access',
    superDescription: 'Your super administrator access is confirmed.',
    sessionTitle: 'Sign in again',
    sessionDescription: 'Your sign-in session is no longer active. Check your account state again.',
    mfaTitle: 'Two-step verification required',
    mfaDescription: 'Check your account state and complete authenticator verification to continue.',
    accountTitle: 'This account cannot access administration',
    accountDescription: 'Contact the person managing your account for assistance.',
    unavailableTitle: 'Access could not be checked',
    unavailableDescription: 'Your permissions could not be confirmed right now. Try again.',
    checkAgain: 'Check again',
  },
} as const;

export function getStaffAccessMessages(locale: Locale) {
  return messages[locale];
}
