'use client';

import { useId } from 'react';

import { appConfig } from '@/shared/config/app';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';

import { Button } from './Button';
import styles from './LanguageToggle.module.css';

export function LanguageToggle() {
  const labelId = useId();
  const { locale, messages, setLocale } = usePreferences();

  return (
    <div className={styles.field}>
      <span id={labelId} className={styles.label}>
        {messages.preferences.language}
      </span>

      <div role="group" aria-labelledby={labelId} className={styles.buttons}>
        {appConfig.locales.map((candidate) => (
          <Button
            key={candidate}
            lang={candidate}
            aria-pressed={locale === candidate}
            variant={locale === candidate ? 'primary' : 'secondary'}
            onClick={() => setLocale(candidate)}
          >
            {messages.preferences[candidate]}
          </Button>
        ))}
      </div>
    </div>
  );
}
