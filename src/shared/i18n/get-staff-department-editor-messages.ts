import type { Locale } from './types';

const messages = {
  bn: {
    create: 'নতুন বিভাগ যোগ করুন',
    edit: 'বিভাগ সম্পাদনা করুন',
    slug: 'বিভাগের পরিচিতি',
    slugHint: '২–৮০ অক্ষর: ছোট ইংরেজি অক্ষর, সংখ্যা ও একক হাইফেন। যেমন clinical-pathology',
    nameBn: 'বাংলা নাম',
    nameEn: 'ইংরেজি নাম',
    active: 'বিভাগ সক্রিয় রাখুন',
    activeValue: 'সক্রিয়',
    inactiveValue: 'নিষ্ক্রিয়',
    inactiveHint:
      'নিষ্ক্রিয় করলে রোগীদের জন্য এই বিভাগের তথ্য ও সংশ্লিষ্ট পরীক্ষার দৃশ্যমানতা বদলাতে পারে।',
    review: 'পরিবর্তন পর্যালোচনা করুন',
    confirm: 'নিশ্চিত করে সংরক্ষণ করুন',
    back: 'ফিরে গিয়ে সংশোধন করুন',
    cancel: 'বাতিল করুন',
    reviewTitle: 'সংরক্ষণের আগে তথ্য মিলিয়ে নিন',
    saving: 'সংরক্ষণ করা হচ্ছে…',
    saved: 'পরিবর্তন সংরক্ষিত হয়েছে। বর্তমান তালিকা আবার আনুন।',
    invalid: 'তথ্য সঠিক নয়। নাম ও বিভাগের পরিচিতি যাচাই করুন।',
    fieldError: 'এই তথ্যটি সঠিকভাবে পূরণ করুন।',
    'slug-conflict': 'এই পরিচিতি দিয়ে একটি বিভাগ আছে। অন্য পরিচিতি দিন অথবা তালিকা আবার দেখুন।',
    unavailable: 'সংরক্ষণের অনুরোধ শুরু করা যায়নি। আবার চেষ্টা করুন।',
    conflict: 'বিভাগের তথ্য ইতিমধ্যে বদলেছে। বর্তমান তালিকা এনে আবার পর্যালোচনা করুন।',
    'outcome-unknown':
      'পরিবর্তন সংরক্ষিত হয়েছে কি না নিশ্চিত হওয়া যায়নি। আবার সংরক্ষণের আগে বর্তমান তালিকা দেখে মিলিয়ে নিন।',
    'revision-limit':
      'এই বিভাগের পরিবর্তনসীমা পূর্ণ হয়েছে। অ্যাকাউন্ট পরিচালনাকারীর সঙ্গে যোগাযোগ করুন।',
    'department-not-found': 'বিভাগটি পাওয়া যায়নি। বর্তমান তালিকা আবার আনুন।',
    'hospital-not-found': 'হাসপাতালটি পাওয়া যায়নি। অ্যাকাউন্টের অনুমতি যাচাই করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'সংরক্ষণের আগে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে পরিবর্তন করা যাচ্ছে না।',
    forbidden: 'এই হাসপাতালের তথ্য পরিবর্তনের অনুমতি নেই।',
    reload: 'বর্তমান তালিকা আনুন',
    reloadHint:
      'তালিকা আবার আনলে এই ফর্মের অসংরক্ষিত তথ্য মুছে যাবে। প্রয়োজন হলে আগে কপি করে রাখুন।',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
  },
  en: {
    create: 'Add department',
    edit: 'Edit department',
    slug: 'Department identifier',
    slugHint:
      '2–80 characters: lowercase English letters, numbers and single hyphens. Example: clinical-pathology',
    nameBn: 'Bangla name',
    nameEn: 'English name',
    active: 'Keep department active',
    activeValue: 'Active',
    inactiveValue: 'Inactive',
    inactiveHint:
      'Deactivation can change the visibility of this department and its related tests for patients.',
    review: 'Review changes',
    confirm: 'Confirm and save',
    back: 'Go back and edit',
    cancel: 'Cancel',
    reviewTitle: 'Check these details before saving',
    saving: 'Saving…',
    saved: 'Changes saved. Reload the current list.',
    invalid: 'The information is invalid. Check the names and department identifier.',
    fieldError: 'Enter a valid value for this field.',
    'slug-conflict':
      'A department already uses this identifier. Choose another identifier or reload the list.',
    unavailable: 'The save request could not be started. Please try again.',
    conflict:
      'This department has changed. Reload the current list and review it before editing again.',
    'outcome-unknown':
      'We could not confirm whether the changes were saved. Check the current list before saving again.',
    'revision-limit':
      'This department has reached its revision limit. Contact the account administrator.',
    'department-not-found': 'The department could not be found. Reload the current list.',
    'hospital-not-found': 'The hospital could not be found. Check your account access.',
    'signed-out': 'Your session has ended. Please sign in again.',
    'mfa-required': 'Complete security verification before saving.',
    'account-unavailable': 'Changes are currently unavailable for this account.',
    forbidden: 'You do not have permission to change this hospital’s information.',
    reload: 'Load current list',
    reloadHint: 'Reloading will discard unsaved form values. Copy them first if needed.',
    checkAccess: 'Check account access',
  },
} as const;

export function getStaffDepartmentEditorMessages(locale: Locale) {
  return messages[locale];
}
