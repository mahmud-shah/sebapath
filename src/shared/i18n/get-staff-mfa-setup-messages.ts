import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'অথেনটিকেটর সেটআপ',
    description:
      'আপনার অথেনটিকেটর অ্যাপে নতুন অ্যাকাউন্ট যোগ করুন এবং এই কিউআর কোডটি স্ক্যান করুন।',
    qrAlt: 'সেবাপথ অথেনটিকেটর সেটআপের কিউআর কোড',
    manualHeading: 'স্ক্যান করতে পারছেন না?',
    manualDescription:
      'অ্যাপে ম্যানুয়ালি সেটআপ করার বিকল্প বেছে নিন। নিচের কী ব্যবহার করুন এবং সময়ভিত্তিক কোড নির্বাচন করুন।',
    keyLabel: 'সেটআপ কী',
    privacy:
      'এই কিউআর কোড ও সেটআপ কী গোপন রাখুন। এগুলো কাউকে পাঠাবেন না বা শেয়ার করা ডিভাইসে সংরক্ষণ করবেন না।',
    nextStep: 'অ্যাকাউন্ট যোগ করার পর অ্যাপে দেখানো ছয় অঙ্কের কোড দিয়ে নিচে যাচাই সম্পন্ন করুন।',
    unavailable: 'সেটআপের তথ্য দেখানো যাচ্ছে না। এই পৃষ্ঠার পুনরুদ্ধার নির্দেশনা অনুসরণ করুন।',
  },
  en: {
    heading: 'Set up your authenticator',
    description: 'Add a new account in your authenticator app and scan this QR code.',
    qrAlt: 'Sebapath authenticator setup QR code',
    manualHeading: 'Unable to scan?',
    manualDescription:
      'Choose manual setup in your app. Enter the key below and select time-based codes.',
    keyLabel: 'Setup key',
    privacy:
      'Keep this QR code and setup key private. Do not send them to anyone or save them on a shared device.',
    nextStep:
      'After adding the account, complete verification below using the six-digit code shown in your app.',
    unavailable:
      'The setup information cannot be displayed. Follow the recovery instructions on this page.',
  },
} as const;

export function getStaffMfaSetupMessages(locale: Locale) {
  return messages[locale];
}
