import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'কক্ষের তালিকা',
    loading: 'কক্ষের তালিকা আনা হচ্ছে…',
    empty: 'এই হাসপাতালে এখনো কোনো কক্ষ যোগ করা হয়নি।',
    unavailable: 'কক্ষের তালিকা আনা যায়নি। আবার চেষ্টা করুন।',
    invalid: 'হাসপাতালের তথ্য সঠিক নয়। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'কক্ষের তালিকা দেখতে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে প্রশাসনিক তথ্য দেখা যাচ্ছে না।',
    forbidden: 'এই হাসপাতালের কক্ষ দেখার প্রশাসনিক অনুমতি নেই।',
    'hospital-not-found': 'হাসপাতালটি পাওয়া যায়নি। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    retry: 'কক্ষের তালিকা আবার আনুন',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    roomNumber: 'কক্ষ নম্বর',
  },
  en: {
    heading: 'Rooms',
    loading: 'Loading rooms…',
    empty: 'No rooms have been added to this hospital yet.',
    unavailable: 'The room list could not be loaded. Please try again.',
    invalid: 'The hospital information is invalid. Check your account access again.',
    'signed-out': 'Your session has ended. Please sign in again.',
    'mfa-required': 'Complete security verification to view rooms.',
    'account-unavailable': 'Administrative information is currently unavailable for this account.',
    forbidden: 'You do not have administrative access to this hospital’s rooms.',
    'hospital-not-found': 'The hospital could not be found. Check your account access again.',
    retry: 'Reload room list',
    checkAccess: 'Check account access',
    active: 'Active',
    inactive: 'Inactive',
    roomNumber: 'Room',
  },
} as const;

export function getStaffRoomsMessages(locale: Locale) {
  return messages[locale];
}
