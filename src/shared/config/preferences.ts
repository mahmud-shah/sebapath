import { appConfig } from '@/shared/config/app';

export const preferencesConfig = {
  storageKey: 'sebapath.ui-preferences.v1',
  changeEvent: 'sebapath:preferences-change',
  systemThemeQuery: '(prefers-color-scheme: dark)',
  defaultLocale: appConfig.defaultLocale,
  defaultTheme: 'system',
  themes: ['light', 'dark', 'system'],
} as const;
