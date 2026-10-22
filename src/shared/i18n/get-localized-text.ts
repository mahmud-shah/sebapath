import type { Locale } from './types';

export function getLocalizedText(
  bangla: string | null,
  english: string | null,
  locale: Locale,
): Readonly<{ text: string; lang: Locale }> | null {
  const preferred = locale === 'bn' ? bangla : english;
  const fallback = locale === 'bn' ? english : bangla;
  const preferredText = preferred?.trim();

  if (preferredText) {
    return {
      text: preferredText,
      lang: locale,
    };
  }

  const fallbackText = fallback?.trim();

  if (fallbackText) {
    return {
      text: fallbackText,
      lang: locale === 'bn' ? 'en' : 'bn',
    };
  }

  return null;
}
