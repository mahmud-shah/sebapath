import type { testDetailEn } from './test-detail.en';

export const testDetailBn = {
  openDetails: 'পরীক্ষার বিস্তারিত দেখুন',
  backToDirectory: 'পরীক্ষার তালিকায় ফিরুন',
  unknown: 'তথ্য পাওয়া যায়নি',
  locationHeading: 'কোথায় যাবেন',
  department: 'বিভাগ',
  building: 'ভবন',
  floor: 'তলা',
  room: 'রুম নম্বর',
  landmark: 'কাছের পরিচিত স্থান',
  directionsHeading: 'যেভাবে পৌঁছাবেন',
  directionsUnknown: 'পথনির্দেশ পাওয়া যায়নি। হাসপাতালের তথ্যকেন্দ্র থেকে পথ নিশ্চিত করুন।',
  hospitalMap: 'Google Maps-এ হাসপাতালের অবস্থান',
  buildingMap: 'Google Maps-এ ভবনের অবস্থান',
  entranceMap: 'Google Maps-এ প্রবেশপথের অবস্থান',
  mapExplanation:
    'পিনটি বোতামে উল্লেখ করা স্থানের অবস্থান দেখায়। তলা ও রুম খুঁজতে নিচের লিখিত নির্দেশনা অনুসরণ করুন।',
  mapVerifiedAt: 'মানচিত্রের অবস্থান যাচাই:',
  updatedAt: 'পরীক্ষার তথ্য হালনাগাদ:',
  loadingTitle: 'পরীক্ষার বিস্তারিত আসছে',
  loadingDescription: 'নির্বাচিত পরীক্ষার তথ্য আনা হচ্ছে।',
  errorTitle: 'পরীক্ষার বিস্তারিত আনা যায়নি',
  errorDescription: 'আবার চেষ্টা করুন অথবা হাসপাতাল নির্বাচনে ফিরে যান।',
  missingTitle: 'পরীক্ষাটি পাওয়া যায়নি',
  missingDescription: 'নির্বাচিত হাসপাতালে পরীক্ষাটি এখন পাওয়া যাচ্ছে না অথবা ঠিকানাটি সঠিক নয়।',
  retry: 'আবার চেষ্টা করুন',
} satisfies typeof testDetailEn;
