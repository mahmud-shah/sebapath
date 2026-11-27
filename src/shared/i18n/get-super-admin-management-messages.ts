import type { Locale } from './types';

const messages = {
  en: {
    heading: 'Manage super administrators',
    email: 'Staff email',
    lookup: 'Look up super admin status',
    checking: 'Checking the status…',
    invalid: 'Enter one complete email address.',
    noAccount:
      'No staff account uses this email. Create the account in Supabase Authentication first.',
    ambiguous: 'This email belongs to more than one account. Fix the accounts in Supabase.',
    absent: 'This user is not a super administrator.',
    inactive: 'This user has inactive super administrator access.',
    active: 'This user is an active super administrator.',
    grant: 'Grant super admin access',
    revoke: 'Revoke super admin access',
    confirmGrant: 'Confirm grant',
    confirmRevoke: 'Confirm revocation',
    review:
      'Check the staff email below before confirming. A super administrator can manage every hospital.',
    self: 'This is your own account. After revoking, you will no longer be a super administrator.',
    cancel: 'Cancel',
    saving: 'Saving the change…',
    saved: 'Change saved. Look up the status again to check it.',
    conflict: 'The status changed since you checked it. Look it up again before continuing.',
    unknown:
      'The change may have been saved. Look up the current status before taking further action.',
    membershipMissing: 'This user is no longer a super administrator. Look up the status again.',
    userMissing: 'This staff account no longer exists. Look up the email again.',
    lastSuperAdmin:
      'This is the only active super administrator. Grant access to another account before revoking this one.',
    unavailable: 'Could not complete the request. Look up the status again.',
  },
  bn: {
    heading: 'সুপার অ্যাডমিনের দায়িত্ব পরিচালনা',
    email: 'কর্মীর ইমেইল',
    lookup: 'সুপার অ্যাডমিন অবস্থা যাচাই করুন',
    checking: 'অবস্থা যাচাই করা হচ্ছে…',
    invalid: 'একটি সম্পূর্ণ ইমেইল ঠিকানা লিখুন।',
    noAccount:
      'এই ইমেইলের কোনো কর্মী অ্যাকাউন্ট নেই। আগে Supabase Authentication-এ অ্যাকাউন্টটি তৈরি করুন।',
    ambiguous: 'এই ইমেইল একাধিক অ্যাকাউন্টে আছে। Supabase-এ অ্যাকাউন্টগুলো ঠিক করুন।',
    absent: 'এই ব্যবহারকারী সুপার অ্যাডমিন নন।',
    inactive: 'এই ব্যবহারকারীর সুপার অ্যাডমিন অনুমতি বর্তমানে নিষ্ক্রিয়।',
    active: 'এই ব্যবহারকারী বর্তমানে একজন সক্রিয় সুপার অ্যাডমিন।',
    grant: 'সুপার অ্যাডমিন অনুমতি দিন',
    revoke: 'সুপার অ্যাডমিন অনুমতি প্রত্যাহার করুন',
    confirmGrant: 'অনুমতি দেওয়া নিশ্চিত করুন',
    confirmRevoke: 'প্রত্যাহার নিশ্চিত করুন',
    review:
      'নিশ্চিত করার আগে নিচে কর্মীর ইমেইল মিলিয়ে নিন। সুপার অ্যাডমিন সব হাসপাতাল পরিচালনা করতে পারেন।',
    self: 'এটি আপনার নিজের অ্যাকাউন্ট। প্রত্যাহার করলে আপনি আর সুপার অ্যাডমিন থাকবেন না।',
    cancel: 'বাতিল করুন',
    saving: 'পরিবর্তন সংরক্ষণ করা হচ্ছে…',
    saved: 'পরিবর্তন সংরক্ষিত হয়েছে। বর্তমান অবস্থা জানতে আবার যাচাই করুন।',
    conflict: 'আপনি যাচাই করার পর অবস্থা পরিবর্তিত হয়েছে। এগিয়ে যাওয়ার আগে আবার যাচাই করুন।',
    unknown:
      'পরিবর্তনটি সংরক্ষিত হয়ে থাকতে পারে। অন্য কোনো পদক্ষেপ নেওয়ার আগে বর্তমান অবস্থা যাচাই করুন।',
    membershipMissing: 'এই ব্যবহারকারী আর সুপার অ্যাডমিন নন। আবার যাচাই করুন।',
    userMissing: 'এই কর্মী অ্যাকাউন্টটি আর নেই। ইমেইলটি আবার যাচাই করুন।',
    lastSuperAdmin:
      'এটিই একমাত্র সক্রিয় সুপার অ্যাডমিন অ্যাকাউন্ট। প্রত্যাহারের আগে অন্য একটি অ্যাকাউন্টকে অনুমতি দিন।',
    unavailable: 'অনুরোধটি সম্পন্ন করা যায়নি। অবস্থা আবার যাচাই করুন।',
  },
} as const;

export function getSuperAdminManagementMessages(locale: Locale) {
  return messages[locale];
}
