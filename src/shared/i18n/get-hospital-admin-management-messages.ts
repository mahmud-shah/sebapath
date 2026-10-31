import type { Locale } from './types';

const messages = {
  en: {
    heading: 'Manage hospital administrators',
    hospital: 'Hospital ID',
    user: 'Staff user ID',
    lookup: 'Look up assignment',
    checking: 'Checking the assignment…',
    invalid: 'Enter the full UUID for both the hospital and the staff user.',
    absent: 'No hospital administrator assignment was found for this user at this hospital.',
    inactive: 'This user has an inactive assignment at this hospital.',
    active: 'This user is an active administrator at this hospital.',
    grant: 'Grant hospital access',
    revoke: 'Revoke hospital access',
    confirmGrant: 'Confirm grant',
    confirmRevoke: 'Confirm revocation',
    review: 'Check the hospital and staff user below before confirming.',
    cancel: 'Cancel',
    saving: 'Saving the change…',
    saved: 'Change saved. Look up the assignment again to check its current status.',
    conflict: 'The assignment changed since you checked it. Look it up again before continuing.',
    unknown:
      'The change may have been saved. Look up the current assignment before taking further action.',
    hospitalMissing: 'Hospital not found. Check the hospital ID.',
    membershipMissing: 'The assignment no longer exists. Look it up again.',
    ineligible: 'This account is not eligible for a hospital administrator assignment.',
    unavailable: 'Could not complete the request. Look up the assignment again.',
  },
  bn: {
    heading: 'হাসপাতাল প্রশাসকের দায়িত্ব পরিচালনা',
    hospital: 'হাসপাতালের আইডি',
    user: 'কর্মীর ইউজার আইডি',
    lookup: 'দায়িত্ব যাচাই করুন',
    checking: 'দায়িত্ব যাচাই করা হচ্ছে…',
    invalid: 'হাসপাতাল ও কর্মী উভয়ের সম্পূর্ণ UUID লিখুন।',
    absent: 'এই হাসপাতালে এই ব্যবহারকারীর কোনো প্রশাসনিক দায়িত্ব পাওয়া যায়নি।',
    inactive: 'এই হাসপাতালে এই ব্যবহারকারীর প্রশাসনিক দায়িত্ব বর্তমানে নিষ্ক্রিয়।',
    active: 'এই ব্যবহারকারী বর্তমানে এই হাসপাতালের একজন সক্রিয় প্রশাসক।',
    grant: 'প্রশাসনিক অনুমতি দিন',
    revoke: 'প্রশাসনিক অনুমতি প্রত্যাহার করুন',
    confirmGrant: 'অনুমতি দেওয়া নিশ্চিত করুন',
    confirmRevoke: 'প্রত্যাহার নিশ্চিত করুন',
    review: 'নিশ্চিত করার আগে নিচে হাসপাতাল ও কর্মীর আইডি মিলিয়ে নিন।',
    cancel: 'বাতিল করুন',
    saving: 'পরিবর্তন সংরক্ষণ করা হচ্ছে…',
    saved: 'পরিবর্তন সংরক্ষিত হয়েছে। বর্তমান অবস্থা জানতে দায়িত্ব আবার যাচাই করুন।',
    conflict: 'আপনি যাচাই করার পর দায়িত্ব পরিবর্তিত হয়েছে। এগিয়ে যাওয়ার আগে আবার যাচাই করুন।',
    unknown:
      'পরিবর্তনটি সংরক্ষিত হয়ে থাকতে পারে। অন্য কোনো পদক্ষেপ নেওয়ার আগে বর্তমান দায়িত্ব যাচাই করুন।',
    hospitalMissing: 'হাসপাতাল পাওয়া যায়নি। হাসপাতালের আইডি মিলিয়ে দেখুন।',
    membershipMissing: 'দায়িত্বটি আর নেই। আবার যাচাই করুন।',
    ineligible: 'এই অ্যাকাউন্টকে হাসপাতাল প্রশাসকের দায়িত্ব দেওয়া যাবে না।',
    unavailable: 'অনুরোধটি সম্পন্ন করা যায়নি। দায়িত্ব আবার যাচাই করুন।',
  },
} as const;

export function getHospitalAdminManagementMessages(locale: Locale) {
  return messages[locale];
}
