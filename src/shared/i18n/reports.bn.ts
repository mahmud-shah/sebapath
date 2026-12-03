import type { reportsEn } from './reports.en';

export const reportsBn = {
  heading: 'দালাল বা অতিরিক্ত টাকা চাওয়ার অভিযোগ',
  description: 'এই হাসপাতালে কী ঘটেছে জানান। অভিযোগ করতে অ্যাকাউন্ট প্রয়োজন নেই।',
  privacy:
    'এই ফর্মে শুধু অভিযোগের ধরন ও প্রয়োজনে রুম বা জায়গা বেছে নিতে হয়। ব্যক্তিগত বা চিকিৎসাসংক্রান্ত তথ্য দেবেন না।',
  categoryLabel: 'কী ঘটেছে?',
  chooseCategory: 'অভিযোগের ধরন বেছে নিন',
  categories: {
    broker_solicitation: 'দালাল যোগাযোগ করেছে বা চাপ দিয়েছে',
    overcharging: 'অফিসিয়াল মূল্যের চেয়ে বেশি টাকা চেয়েছে',
    unofficial_payment: 'নির্ধারিত পদ্ধতির বাইরে টাকা চেয়েছে',
  },
  locationLabel: 'কোথায় ঘটেছে?',
  locationUnspecified: 'জায়গা নির্দিষ্ট করছি না',
  locationHint: 'জানা থাকলে যে রুম বা জায়গায় ঘটেছে সেটি বেছে নিন।',
  testRoomGroup: 'এই পরীক্ষার রুম',
  placesGroup: 'সাধারণ জায়গা',
  otherRoomsGroup: 'হাসপাতালের অন্যান্য রুম',
  places: {
    main_gate: 'প্রধান ফটক',
    ticket_counter: 'টিকিট কাউন্টার',
    payment_counter: 'টাকা জমার কাউন্টার',
    pharmacy: 'ফার্মেসি',
    corridor: 'করিডোর বা অপেক্ষার জায়গা',
    outside_hospital: 'হাসপাতালের বাইরে',
  },
  submit: 'অভিযোগ পাঠান',
  submitting: 'পাঠানো হচ্ছে',
  sendingTitle: 'আপনার অভিযোগ পাঠানো হচ্ছে',
  sendingDescription: 'অপেক্ষা করুন। একই অভিযোগ আবার পাঠাবেন না।',
  validationTitle: 'অভিযোগের ধরন বেছে নিন',
  validationDescription: 'পাঠানোর আগে কী ঘটেছে তা বেছে নিন।',
  successTitle: 'আপনার অভিযোগ সংরক্ষিত হয়েছে',
  successDescription:
    'অভিযোগ সংরক্ষিত হওয়ার অর্থ এই নয় যে সেটি ইতিমধ্যে পর্যালোচনা বা সমাধান করা হয়েছে।',
  reference: 'অভিযোগের রেফারেন্স:',
  rateTitle: 'সাময়িকভাবে অভিযোগ পাঠানো সীমিত আছে',
  rateDescription: 'কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
  rejectedTitle: 'অভিযোগটি গ্রহণ করা হয়নি',
  rejectedDescription:
    'নির্বাচিত তথ্য দেখুন। রুমটি পাওয়া না গেলে জায়গা নির্দিষ্ট না করার বিকল্প বেছে নিন।',
  offlineTitle: 'ইন্টারনেট সংযোগ নেই',
  offlineDescription: 'অভিযোগটি পাঠানো হয়নি। আপনার বাছাই রাখা আছে; সংযোগ ফিরলে আবার পাঠান।',
  unavailableTitle: 'এই হাসপাতালে অভিযোগ পাঠানো যাচ্ছে না',
  unavailableDescription:
    'নির্বাচিত হাসপাতালটি পাওয়া যাচ্ছে না। হাসপাতাল নির্বাচনে ফিরে আবার দেখুন।',
  uncertainTitle: 'অভিযোগ জমা হয়েছে কি না নিশ্চিত করা যাচ্ছে না',
  uncertainDescription:
    'অভিযোগটি ইতিমধ্যে সংরক্ষিত হয়ে থাকতে পারে। আবার পাঠালে একই অভিযোগ দ্বিতীয়বার জমা হতে পারে।',
  demoNotice: 'ডেমো হাসপাতাল: এই ফর্মে শুধু পরীক্ষামূলক অভিযোগ পাঠান।',
} satisfies typeof reportsEn;
