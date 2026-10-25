import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'নিরাপত্তা যাচাই',
    description: 'আপনার অথেনটিকেটর অ্যাপে দেখানো ছয় অঙ্কের কোড লিখুন।',
    code: 'যাচাইকরণ কোড',
    hint: 'শুরুর শূন্যসহ পুরো কোডটি লিখুন।',
    invalid: 'ইংরেজি অঙ্কে ছয় সংখ্যার কোড লিখুন।',
    submit: 'কোড যাচাই করুন',
    submitting: 'কোড যাচাই হচ্ছে…',
    errorTitle: 'যাচাই সম্পন্ন হয়নি',
    rejected: 'কোডটি গ্রহণ করা হয়নি। অ্যাপের বর্তমান কোড দিয়ে আবার চেষ্টা করুন।',
    rateLimited: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    unavailable: 'এই মুহূর্তে যাচাই সম্পন্ন করা যাচ্ছে না। আবার চেষ্টা করুন।',
    verifiedTitle: 'নিরাপত্তা যাচাই সম্পন্ন',
    verifiedDescription: 'এরপর আপনার প্রশাসনিক অনুমতি পরীক্ষা করা হবে।',
  },
  en: {
    heading: 'Security verification',
    description: 'Enter the six-digit code shown in your authenticator app.',
    code: 'Verification code',
    hint: 'Enter the complete code, including any leading zeros.',
    invalid: 'Enter a six-digit code using digits 0–9.',
    submit: 'Verify code',
    submitting: 'Verifying code…',
    errorTitle: 'Verification incomplete',
    rejected: 'The code was not accepted. Try again with the current code from your app.',
    rateLimited: 'Too many attempts. Wait a while before trying again.',
    unavailable: 'Verification could not be completed right now. Please try again.',
    verifiedTitle: 'Security verification complete',
    verifiedDescription: 'Your administrative permissions will be checked next.',
  },
} as const;

export function getStaffMfaMessages(locale: Locale) {
  return messages[locale];
}
