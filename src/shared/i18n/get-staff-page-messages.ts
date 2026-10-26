import type { Locale } from './types';

const messages = {
  bn: {
    loadingTitle: 'অ্যাকাউন্ট যাচাই হচ্ছে',
    loadingDescription: 'অনুগ্রহ করে অপেক্ষা করুন।',
    unavailableTitle: 'অ্যাকাউন্টের অবস্থা পাওয়া যাচ্ছে না',
    unavailableDescription:
      'এই মুহূর্তে যাচাই সম্পন্ন করা যায়নি। আবার চেষ্টা করুন অথবা সাইন আউট করুন।',
    unsupportedTitle: 'এই যাচাই পদ্ধতি এখানে সমর্থিত নয়',
    unsupportedDescription:
      'এই অ্যাকাউন্টের যাচাই পদ্ধতি দিয়ে এখানে এগোনো যাচ্ছে না। অ্যাকাউন্ট পরিচালনাকারীর সহায়তা নিন।',
    verifiedTitle: 'পরিচয় যাচাই সম্পন্ন',
    verifiedDescription:
      'আপনার দুই ধাপের যাচাই সম্পন্ন হয়েছে। প্রশাসনিক প্রবেশাধিকার এখনো নিশ্চিত করা হয়নি।',
    retry: 'আবার চেষ্টা করুন',
    signOut: 'সাইন আউট',
    signingOutTitle: 'সাইন আউট হচ্ছে',
    signingOutDescription: 'অনুগ্রহ করে অপেক্ষা করুন।',
    signOutErrorTitle: 'সাইন আউটের ফলাফল নিশ্চিত করা যায়নি',
    signOutErrorDescription:
      'অ্যাকাউন্টের বর্তমান অবস্থা পরীক্ষা করুন অথবা সাইন আউট আবার চেষ্টা করুন।',
  },
  en: {
    loadingTitle: 'Checking your account',
    loadingDescription: 'Please wait.',
    unavailableTitle: 'Account state unavailable',
    unavailableDescription: 'Verification could not be completed right now. Try again or sign out.',
    unsupportedTitle: 'Verification method not supported here',
    unsupportedDescription:
      'This account uses a verification method that cannot be completed here. Contact the person managing your account.',
    verifiedTitle: 'Identity verified',
    verifiedDescription:
      'Your two-step verification is complete. Administrative access has not yet been confirmed.',
    retry: 'Check again',
    signOut: 'Sign out',
    signingOutTitle: 'Signing out',
    signingOutDescription: 'Please wait.',
    signOutErrorTitle: 'Sign-out result could not be confirmed',
    signOutErrorDescription: 'Check the current account state or try signing out again.',
  },
} as const;

export function getStaffPageMessages(locale: Locale) {
  return messages[locale];
}
