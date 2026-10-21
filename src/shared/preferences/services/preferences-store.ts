import { preferencesConfig } from '@/shared/config/preferences';

import type { UiPreferences } from '../types/ui-preferences';
import { decodePreferences } from '../utils/decode-preferences';

const serverSnapshot = JSON.stringify(decodePreferences(null));

let sessionPreferences: UiPreferences | null = null;

export const preferencesStore = {
  getServerSnapshot(): string {
    return serverSnapshot;
  },

  getSnapshot(): string {
    if (typeof window === 'undefined') {
      return serverSnapshot;
    }

    if (sessionPreferences !== null) {
      return JSON.stringify(sessionPreferences);
    }

    try {
      return JSON.stringify(
        decodePreferences(window.localStorage.getItem(preferencesConfig.storageKey)),
      );
    } catch {
      return serverSnapshot;
    }
  },

  subscribe(listener: () => void): () => void {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === preferencesConfig.storageKey) {
        sessionPreferences = null;
        listener();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(preferencesConfig.changeEvent, listener);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(preferencesConfig.changeEvent, listener);
    };
  },

  update(changes: Partial<UiPreferences>): void {
    if (typeof window === 'undefined') {
      return;
    }

    const next: UiPreferences = {
      ...decodePreferences(preferencesStore.getSnapshot()),
      ...changes,
    };

    try {
      window.localStorage.setItem(preferencesConfig.storageKey, JSON.stringify(next));
      sessionPreferences = null;
    } catch {
      sessionPreferences = next;
    }

    window.dispatchEvent(new Event(preferencesConfig.changeEvent));
  },
};
