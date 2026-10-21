'use client';

import { useContext } from 'react';

import { PreferencesContext } from '../preferences-context';

export function usePreferences() {
  const context = useContext(PreferencesContext);

  if (context === null) {
    throw new Error('PREFERENCES_PROVIDER_REQUIRED');
  }

  return context;
}
