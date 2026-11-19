import type { Locale } from './types';

const messages = {
  bn: {
    create: 'নতুন প্রয়োজনীয় জিনিস যোগ করুন',
    edit: 'প্রয়োজনীয় জিনিস সম্পাদনা করুন',
    slug: 'জিনিসের পরিচিতি',
    slugHint: '২–১২০ অক্ষর: ছোট ইংরেজি অক্ষর, সংখ্যা ও একক হাইফেন। যেমন national-id-card',
    nameBn: 'বাংলা নাম',
    nameEn: 'ইংরেজি নাম',
    descriptionHint: 'বিবরণ ঐচ্ছিক। দিলে বাংলা ও ইংরেজি দুটোই দিন।',
    descriptionBn: 'বিবরণ (বাংলা)',
    descriptionEn: 'বিবরণ (ইংরেজি)',
    descriptionError:
      'বিবরণ দুই ভাষাতেই দিন, প্রতিটি সর্বোচ্চ ১০০০ অক্ষর। না দিলে দুটোই খালি রাখুন।',
    notProvided: 'দেওয়া হয়নি',
    active: 'জিনিসটি সক্রিয় রাখুন',
    activeValue: 'সক্রিয়',
    inactiveValue: 'নিষ্ক্রিয়',
    inactiveHint:
      'নিষ্ক্রিয় করলে যেসব পরীক্ষার সঙ্গে এটি যুক্ত, সেগুলোর তালিকায় রোগীরা এটি আর দেখবেন না।',
    review: 'পরিবর্তন পর্যালোচনা করুন',
    confirm: 'নিশ্চিত করে সংরক্ষণ করুন',
    back: 'ফিরে গিয়ে সংশোধন করুন',
    cancel: 'বাতিল করুন',
    reviewTitle: 'সংরক্ষণের আগে তথ্য মিলিয়ে নিন',
    saving: 'সংরক্ষণ করা হচ্ছে…',
    saved: 'পরিবর্তন সংরক্ষিত হয়েছে। বর্তমান তালিকা আবার আনুন।',
    invalid: 'তথ্য সঠিক নয়। চিহ্নিত ঘরগুলো যাচাই করুন।',
    fieldError: 'এই তথ্যটি সঠিকভাবে পূরণ করুন।',
    'slug-conflict': 'এই পরিচিতি দিয়ে একটি জিনিস আছে। অন্য পরিচিতি দিন অথবা তালিকা আবার দেখুন।',
    unavailable: 'সংরক্ষণের অনুরোধ শুরু করা যায়নি। আবার চেষ্টা করুন।',
    conflict: 'জিনিসটির তথ্য ইতিমধ্যে বদলেছে। বর্তমান তালিকা এনে আবার পর্যালোচনা করুন।',
    'outcome-unknown':
      'পরিবর্তন সংরক্ষিত হয়েছে কি না নিশ্চিত হওয়া যায়নি। আবার সংরক্ষণের আগে বর্তমান তালিকা দেখে মিলিয়ে নিন।',
    'revision-limit':
      'এই জিনিসের পরিবর্তনসীমা পূর্ণ হয়েছে। অ্যাকাউন্ট পরিচালনাকারীর সঙ্গে যোগাযোগ করুন।',
    'checklist-item-not-found': 'জিনিসটি পাওয়া যায়নি। বর্তমান তালিকা আবার আনুন।',
    'hospital-not-found': 'হাসপাতালটি পাওয়া যায়নি। অ্যাকাউন্টের অনুমতি যাচাই করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'সংরক্ষণের আগে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে পরিবর্তন করা যাচ্ছে না।',
    forbidden: 'এই হাসপাতালের তথ্য পরিবর্তনের অনুমতি নেই।',
    reload: 'বর্তমান তালিকা আনুন',
    reloadHint:
      'তালিকা আবার আনলে এই ফর্মের অসংরক্ষিত তথ্য মুছে যাবে। প্রয়োজন হলে আগে কপি করে রাখুন।',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
  },
  en: {
    create: 'Add item to bring',
    edit: 'Edit item to bring',
    slug: 'Item identifier',
    slugHint:
      '2–120 characters: lowercase English letters, numbers and single hyphens. Example: national-id-card',
    nameBn: 'Bangla name',
    nameEn: 'English name',
    descriptionHint:
      'The description is optional. If you add one, give it in both Bangla and English.',
    descriptionBn: 'Description (Bangla)',
    descriptionEn: 'Description (English)',
    descriptionError:
      'Give the description in both languages, up to 1000 characters each, or leave both empty.',
    notProvided: 'Not provided',
    active: 'Keep item active',
    activeValue: 'Active',
    inactiveValue: 'Inactive',
    inactiveHint:
      'Patients will no longer see an inactive item in the lists of the tests it is linked to.',
    review: 'Review changes',
    confirm: 'Confirm and save',
    back: 'Go back and edit',
    cancel: 'Cancel',
    reviewTitle: 'Check these details before saving',
    saving: 'Saving…',
    saved: 'Changes saved. Reload the current list.',
    invalid: 'The information is invalid. Check the marked fields.',
    fieldError: 'Enter a valid value for this field.',
    'slug-conflict':
      'An item already uses this identifier. Choose another identifier or reload the list.',
    unavailable: 'The save request could not be started. Please try again.',
    conflict: 'This item has changed. Reload the current list and review it before editing again.',
    'outcome-unknown':
      'We could not confirm whether the changes were saved. Check the current list before saving again.',
    'revision-limit':
      'This item has reached its revision limit. Contact the account administrator.',
    'checklist-item-not-found': 'The item could not be found. Reload the current list.',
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

export function getStaffChecklistItemEditorMessages(locale: Locale) {
  return messages[locale];
}
