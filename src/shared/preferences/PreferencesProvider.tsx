'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { preferencesConfig } from '@/shared/config/preferences';
import { getMessages } from '@/shared/i18n/get-messages';

import { PreferencesContext } from './preferences-context';
import { preferencesStore } from './services/preferences-store';
import type { PreferencesContextValue } from './types/ui-preferences';
import { decodePreferences } from './utils/decode-preferences';

type PreferencesProviderProps = Readonly<{
  children: ReactNode;
}>;

export function PreferencesProvider({ children }: PreferencesProviderProps) {
  const snapshot = useSyncExternalStore(
    preferencesStore.subscribe,
    preferencesStore.getSnapshot,
    preferencesStore.getServerSnapshot,
  );

  const { locale, theme } = decodePreferences(snapshot);
  const messages = getMessages(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = messages.metadata.title;
  }, [locale, messages.metadata.title]);

  useEffect(() => {
    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(preferencesConfig.systemThemeQuery)
        : null;

    const applyTheme = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (media?.matches ? 'dark' : 'light') : theme;
    };

    applyTheme();

    if (theme !== 'system' || media === null) {
      return;
    }

    media.addEventListener('change', applyTheme);

    return () => {
      media.removeEventListener('change', applyTheme);
    };
  }, [theme]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      locale,
      theme,
      messages: getMessages(locale),
      setLocale: (nextLocale) => {
        preferencesStore.update({ locale: nextLocale });
      },
      setTheme: (nextTheme) => {
        preferencesStore.update({ theme: nextTheme });
      },
    }),
    [locale, theme],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
