'use client';

import { createContext } from 'react';

import type { PreferencesContextValue } from './types/ui-preferences';

export const PreferencesContext = createContext<PreferencesContextValue | null>(null);
