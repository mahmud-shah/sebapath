import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'নোটিশের তালিকা',
    loading: 'নোটিশের তালিকা আনা হচ্ছে…',
    empty: 'এই হাসপাতালে এখনো কোনো নোটিশ যোগ করা হয়নি।',
    unavailable: 'নোটিশের তালিকা আনা যায়নি। আবার চেষ্টা করুন।',
    invalid: 'হাসপাতালের তথ্য সঠিক নয়। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'নোটিশ দেখতে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে প্রশাসনিক তথ্য দেখা যাচ্ছে না।',
    forbidden: 'এই হাসপাতালের নোটিশ দেখার প্রশাসনিক অনুমতি নেই।',
    'hospital-not-found': 'হাসপাতালটি পাওয়া যায়নি। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    retry: 'তালিকা আবার আনুন',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    starts: 'শুরু',
    ends: 'শেষ',
    noEnd: 'শেষের সময় নেই',
  },
  en: {
    heading: 'Notices',
    loading: 'Loading notices…',
    empty: 'No notices have been added to this hospital yet.',
    unavailable: 'The notice list could not be loaded. Please try again.',
    invalid: 'The hospital information is invalid. Check your account access again.',
    'signed-out': 'Your session has ended. Please sign in again.',
    'mfa-required': 'Complete security verification to view notices.',
    'account-unavailable': 'Administrative information is currently unavailable for this account.',
    forbidden: 'You do not have administrative access to this hospital’s notices.',
    'hospital-not-found': 'The hospital could not be found. Check your account access again.',
    retry: 'Reload notice list',
    checkAccess: 'Check account access',
    active: 'Active',
    inactive: 'Inactive',
    starts: 'Starts',
    ends: 'Ends',
    noEnd: 'No end time',
  },
} as const;

export function getStaffNoticesMessages(locale: Locale) {
  return messages[locale];
}
