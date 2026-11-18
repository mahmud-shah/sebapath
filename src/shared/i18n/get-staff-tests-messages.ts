import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'পরীক্ষার তালিকা',
    loading: 'পরীক্ষার তালিকা আনা হচ্ছে…',
    empty: 'এই হাসপাতালে এখনো কোনো পরীক্ষা যোগ করা হয়নি।',
    unavailable: 'পরীক্ষার তালিকা আনা যায়নি। আবার চেষ্টা করুন।',
    invalid: 'হাসপাতালের তথ্য সঠিক নয়। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'পরীক্ষার তালিকা দেখতে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে প্রশাসনিক তথ্য দেখা যাচ্ছে না।',
    forbidden: 'এই হাসপাতালের পরীক্ষা দেখার প্রশাসনিক অনুমতি নেই।',
    'hospital-not-found': 'হাসপাতালটি পাওয়া যায়নি। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    retry: 'পরীক্ষার তালিকা আবার আনুন',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    noPrice: 'মূল্য দেওয়া হয়নি',
    noAmount: 'পরিমাণ দেওয়া হয়নি',
    free: 'বিনামূল্যে',
    subsidized: 'ভর্তুকিযুক্ত',
    paid: 'মূল্য পরিশোধযোগ্য',
    verifiedPrice: 'যাচাইকৃত মূল্য',
    unverifiedPrice: 'মূল্য যাচাই করা হয়নি',
  },
  en: {
    heading: 'Tests',
    loading: 'Loading tests…',
    empty: 'No tests have been added to this hospital yet.',
    unavailable: 'The test list could not be loaded. Please try again.',
    invalid: 'The hospital information is invalid. Check your account access again.',
    'signed-out': 'Your session has ended. Please sign in again.',
    'mfa-required': 'Complete security verification to view tests.',
    'account-unavailable': 'Administrative information is currently unavailable for this account.',
    forbidden: 'You do not have administrative access to this hospital’s tests.',
    'hospital-not-found': 'The hospital could not be found. Check your account access again.',
    retry: 'Reload test list',
    checkAccess: 'Check account access',
    active: 'Active',
    inactive: 'Inactive',
    noPrice: 'No price entered',
    noAmount: 'amount not entered',
    free: 'Free',
    subsidized: 'Subsidized',
    paid: 'Paid',
    verifiedPrice: 'Verified price',
    unverifiedPrice: 'Price not verified',
  },
} as const;

export function getStaffTestsMessages(locale: Locale) {
  return messages[locale];
}
