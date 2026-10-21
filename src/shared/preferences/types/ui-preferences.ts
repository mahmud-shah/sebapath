import type { preferencesConfig } from '@/shared/config/preferences';
import type { Locale, Messages } from '@/shared/i18n/types';

export type ThemePreference = (typeof preferencesConfig.themes)[number];

export type UiPreferences = Readonly<{
  locale: Locale;
  theme: ThemePreference;
}>;

export type PreferencesContextValue = UiPreferences &
  Readonly<{
    messages: Messages;
    setLocale: (locale: Locale) => void;
    setTheme: (theme: ThemePreference) => void;
  }>;
