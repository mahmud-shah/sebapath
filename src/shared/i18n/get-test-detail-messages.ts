import { testDetailBn } from './test-detail.bn';
import { testDetailEn } from './test-detail.en';
import type { Locale } from './types';

export function getTestDetailMessages(locale: Locale) {
  return locale === 'bn' ? testDetailBn : testDetailEn;
}
