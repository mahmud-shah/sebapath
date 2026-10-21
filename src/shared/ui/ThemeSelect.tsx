'use client';

import { useId } from 'react';

import { preferencesConfig } from '@/shared/config/preferences';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';

import { Select } from './Select';

export function ThemeSelect() {
  const id = useId();
  const { theme, messages, setTheme } = usePreferences();

  return (
    <Select
      id={id}
      label={messages.preferences.theme}
      value={theme}
      onChange={(event) => {
        const nextTheme = preferencesConfig.themes.find(
          (candidate) => candidate === event.currentTarget.value,
        );

        if (nextTheme !== undefined) {
          setTheme(nextTheme);
        }
      }}
    >
      {preferencesConfig.themes.map((candidate) => (
        <option key={candidate} value={candidate}>
          {messages.preferences[candidate]}
        </option>
      ))}
    </Select>
  );
}
