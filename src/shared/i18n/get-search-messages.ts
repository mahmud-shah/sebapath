import { searchBn } from './search.bn';
import { searchEn } from './search.en';
import type { Locale } from './types';

export function getSearchMessages(locale: Locale) {
  return locale === 'bn' ? searchBn : searchEn;
}
