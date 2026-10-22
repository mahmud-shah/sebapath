import { testPlanBn } from './test-plan.bn';
import { testPlanEn } from './test-plan.en';
import type { Locale } from './types';

export function getTestPlanMessages(locale: Locale) {
  return locale === 'bn' ? testPlanBn : testPlanEn;
}
