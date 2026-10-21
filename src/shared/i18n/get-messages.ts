import { bn } from './bn';
import { en } from './en';
import type { Locale, Messages } from './types';

export function getMessages(locale: Locale): Messages {
  return locale === 'en' ? en : bn;
}
