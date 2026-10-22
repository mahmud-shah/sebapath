import { testTrustBn } from './test-trust.bn';
import { testTrustEn } from './test-trust.en';
import type { Locale } from './types';

export function getTestTrustMessages(locale: Locale) {
  return locale === 'bn' ? testTrustBn : testTrustEn;
}
