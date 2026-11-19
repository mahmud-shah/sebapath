import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'আপনার দায়িত্বাধীন হাসপাতাল',
    loading: 'হাসপাতালের তালিকা আনা হচ্ছে…',
    empty: 'বর্তমানে দেখানোর মতো কোনো হাসপাতাল নেই।',
    unavailable: 'হাসপাতালের তালিকা আনা যায়নি। আবার চেষ্টা করুন।',
    'signed-out': 'আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।',
    'mfa-required': 'হাসপাতালের তালিকা দেখতে নিরাপত্তা যাচাই সম্পন্ন করুন।',
    'account-unavailable': 'এই অ্যাকাউন্ট দিয়ে বর্তমানে প্রশাসনিক তথ্য দেখা যাচ্ছে না।',
    forbidden: 'বর্তমানে হাসপাতাল পরিচালনার অনুমতি নেই। আপনার অনুমতি আবার যাচাই করুন।',
    retry: 'তালিকা আবার আনুন',
    checkAccess: 'অ্যাকাউন্টের অনুমতি যাচাই করুন',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    demo: 'ডেমো তথ্য',
    demoDescription: 'ডেমো তথ্য বাস্তব চিকিৎসা, প্রস্তুতি বা অর্থ প্রদানের জন্য ব্যবহার করবেন না।',
    manage: 'হাসপাতালের তথ্য পরিচালনা করুন',
    close: 'পরিচালনা বন্ধ করুন',
    sections: 'হাসপাতালের তথ্যের ধরন',
    departmentsTab: 'বিভাগ',
    roomsTab: 'কক্ষ',
    testsTab: 'পরীক্ষা',
    checklistItemsTab: 'প্রয়োজনীয় জিনিস',
  },
  en: {
    heading: 'Hospitals you manage',
    loading: 'Loading hospitals…',
    empty: 'There are currently no hospitals to display.',
    unavailable: 'The hospital list could not be loaded. Please try again.',
    'signed-out': 'Your session has ended. Please sign in again.',
    'mfa-required': 'Complete security verification to view your hospitals.',
    'account-unavailable': 'Administrative information is currently unavailable for this account.',
    forbidden: 'You currently do not have hospital management access. Check your access again.',
    retry: 'Reload hospital list',
    checkAccess: 'Check account access',
    active: 'Active',
    inactive: 'Inactive',
    demo: 'Demo data',
    demoDescription: 'Do not use demo data for actual medical care, preparation, or payments.',
    manage: 'Manage hospital information',
    close: 'Close management',
    sections: 'Hospital information sections',
    departmentsTab: 'Departments',
    roomsTab: 'Rooms',
    testsTab: 'Tests',
    checklistItemsTab: 'Items to bring',
  },
} as const;

export function getStaffHospitalsMessages(locale: Locale) {
  return messages[locale];
}
