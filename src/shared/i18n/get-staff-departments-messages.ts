import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'বিভাগের তালিকা',
    loading: 'বিভাগের তালিকা আনা হচ্ছে…',
    empty: 'এই হাসপাতালে এখনো কোনো বিভাগ যোগ করা হয়নি।',
    unavailable: 'বিভাগের তালিকা আনা যায়নি। আবার চেষ্টা করুন।',
    invalid: 'হাসপাতালের তথ্য সঠিক নয়। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'বিভাগের তালিকা দেখতে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে প্রশাসনিক তথ্য দেখা যাচ্ছে না।',
    forbidden: 'এই হাসপাতালের বিভাগ দেখার প্রশাসনিক অনুমতি নেই।',
    'hospital-not-found': 'হাসপাতালটি পাওয়া যায়নি। অ্যাকাউন্টের অনুমতি আবার যাচাই করুন।',
    retry: 'বিভাগের তালিকা আবার আনুন',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    show: 'বিভাগ ও কক্ষ দেখুন',
    hide: 'বিভাগ ও কক্ষের তালিকা বন্ধ করুন',
  },
  en: {
    heading: 'Departments',
    loading: 'Loading departments…',
    empty: 'No departments have been added to this hospital yet.',
    unavailable: 'The department list could not be loaded. Please try again.',
    invalid: 'The hospital information is invalid. Check your account access again.',
    'signed-out': 'Your session has ended. Please sign in again.',
    'mfa-required': 'Complete security verification to view departments.',
    'account-unavailable': 'Administrative information is currently unavailable for this account.',
    forbidden: 'You do not have administrative access to this hospital’s departments.',
    'hospital-not-found': 'The hospital could not be found. Check your account access again.',
    retry: 'Reload department list',
    checkAccess: 'Check account access',
    active: 'Active',
    inactive: 'Inactive',
    show: 'View departments and rooms',
    hide: 'Close departments and rooms',
  },
} as const;

export function getStaffDepartmentsMessages(locale: Locale) {
  return messages[locale];
}
