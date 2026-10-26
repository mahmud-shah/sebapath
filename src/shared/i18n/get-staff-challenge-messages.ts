import type { Locale } from './types';

const messages = {
  bn: {
    factorLabel: 'অথেনটিকেটর নির্বাচন করুন',
    unnamedFactor: 'অথেনটিকেটর',
    unfinished:
      'আগের সেটআপটি অসম্পূর্ণ। আপনি ইতিমধ্যে অথেনটিকেটর অ্যাপে অ্যাকাউন্টটি যোগ করে থাকলে, সেই অ্যাপের কোড দিয়ে যাচাই সম্পন্ন করুন।',
    missingSetup:
      'অ্যাপে অ্যাকাউন্টটি যোগ করা না থাকলে এখানে কোড অনুমান করে চেষ্টা করবেন না। সেটআপ পুনরুদ্ধারের জন্য সহায়তা নিন।',
    unavailableTitle: 'অথেনটিকেটর পাওয়া যায়নি',
    unavailableDescription:
      'যাচাই করার মতো কোনো অথেনটিকেটর পাওয়া যায়নি। অ্যাকাউন্টের বর্তমান অবস্থা আবার পরীক্ষা করুন।',
    checkState: 'বর্তমান অবস্থা পরীক্ষা করুন',
  },
  en: {
    factorLabel: 'Choose an authenticator',
    unnamedFactor: 'Authenticator',
    unfinished:
      'An earlier setup is unfinished. If you already added the account to your authenticator app, complete verification using a code from that app.',
    missingSetup:
      'If you did not add the account to your app, do not guess verification codes here. Seek help recovering the setup.',
    unavailableTitle: 'No authenticator available',
    unavailableDescription:
      'No authenticator is available for verification. Check the current account state again.',
    checkState: 'Check current state',
  },
} as const;

export function getStaffChallengeMessages(locale: Locale) {
  return messages[locale];
}
