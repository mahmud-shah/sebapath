import { testInstructionsBn } from './test-instructions.bn';
import { testInstructionsEn } from './test-instructions.en';
import type { Locale } from './types';

export function getTestInstructionsMessages(locale: Locale) {
  return locale === 'bn' ? testInstructionsBn : testInstructionsEn;
}
