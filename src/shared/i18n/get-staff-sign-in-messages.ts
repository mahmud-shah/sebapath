import type { Locale } from './types';

const messages = {
  bn: {
    heading: 'কর্মীদের সাইন ইন',
    description: 'অনুমোদিত হাসপাতাল কর্মকর্তা ও প্রশাসকদের জন্য।',
    email: 'ইমেইল',
    password: 'পাসওয়ার্ড',
    showPassword: 'পাসওয়ার্ড দেখান',
    hidePassword: 'পাসওয়ার্ড লুকান',
    submit: 'সাইন ইন করুন',
    submitting: 'সাইন ইন হচ্ছে…',
    emailError: 'একটি সঠিক ইমেইল ঠিকানা লিখুন।',
    passwordError: 'আপনার পাসওয়ার্ড লিখুন।',
    errorTitle: 'সাইন ইন করা যায়নি',
    rejected: 'ইমেইল ও পাসওয়ার্ড যাচাই করে আবার চেষ্টা করুন।',
    rateLimited: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    unavailable: 'এই মুহূর্তে সাইন ইন করা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
    invalidInput: 'ইমেইল ও পাসওয়ার্ড যাচাই করুন।',
    nextTitle: 'সাইন ইন সম্পন্ন',
    nextDescription: 'প্রশাসনিক কাজের আগে নিরাপত্তা যাচাই ও অনুমতি পরীক্ষা প্রয়োজন।',
    security: 'প্রশাসনিক কাজের জন্য দুই ধাপে পরিচয় যাচাই প্রয়োজন।',
  },
  en: {
    heading: 'Staff sign in',
    description: 'For authorized hospital staff and administrators.',
    email: 'Email',
    password: 'Password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    submit: 'Sign in',
    submitting: 'Signing in…',
    emailError: 'Enter a valid email address.',
    passwordError: 'Enter your password.',
    errorTitle: 'Unable to sign in',
    rejected: 'Check your email and password, then try again.',
    rateLimited: 'Too many attempts. Wait a while before trying again.',
    unavailable: 'Sign-in is temporarily unavailable. Please try again later.',
    invalidInput: 'Check your email and password.',
    nextTitle: 'Signed in',
    nextDescription:
      'Security verification and permission checks are required before administration.',
    security: 'Two-step verification is required for administrative actions.',
  },
} as const;

export function getStaffSignInMessages(locale: Locale) {
  return messages[locale];
}
