'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { offlineConfig } from '@/shared/config/offline';

function loadedUrls(): string[] {
  const resources = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(window.location.origin));

  return [window.location.href, ...resources];
}

export function OfflineSupport() {
  const pathname = usePathname();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      // A worker left by a production run would otherwise answer development pages.
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister())),
        )
        .catch(() => undefined);
      return;
    }

    void navigator.serviceWorker
      .register(offlineConfig.serviceWorkerPath, {
        scope: offlineConfig.serviceWorkerScope,
        updateViaCache: 'none',
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) {
      return;
    }

    let active = true;

    void navigator.serviceWorker.ready
      .then((registration) => {
        if (active) {
          registration.active?.postMessage({
            type: offlineConfig.saveMessageType,
            urls: loadedUrls(),
          });
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [pathname]);

  return null;
}
