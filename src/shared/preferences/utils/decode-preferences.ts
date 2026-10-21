import { preferencesConfig } from '@/shared/config/preferences';

import type { UiPreferences } from '../types/ui-preferences';

export function decodePreferences(raw: string | null): UiPreferences {
  const defaults: UiPreferences = {
    locale: preferencesConfig.defaultLocale,
    theme: preferencesConfig.defaultTheme,
  };

  if (raw === null) {
    return defaults;
  }

  try {
    const value: unknown = JSON.parse(raw);

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return defaults;
    }

    const locale = 'locale' in value ? value.locale : undefined;
    const theme = 'theme' in value ? value.theme : undefined;

    return {
      locale: locale === 'bn' || locale === 'en' ? locale : defaults.locale,
      theme: theme === 'light' || theme === 'dark' || theme === 'system' ? theme : defaults.theme,
    };
  } catch {
    return defaults;
  }
}
