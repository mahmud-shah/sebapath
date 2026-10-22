import { reportsBn } from './reports.bn';
import { reportsEn } from './reports.en';
import type { Locale } from './types';

export function getReportMessages(locale: Locale) {
  return locale === 'bn' ? reportsBn : reportsEn;
}
