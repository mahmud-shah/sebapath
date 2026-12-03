'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { appConfig } from '@/shared/config/app';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import { getOfflineMessages } from '@/shared/i18n/get-offline-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';

import { readSavedAt } from '../utils/read-saved-at';
import styles from './OfflineNotice.module.css';

function currentPage(): string {
  return window.location.href.split('#')[0] ?? window.location.href;
}

export function OfflineNotice() {
  const online = useOnlineStatus();
  const pathname = usePathname();
  const { locale } = usePreferences();
  const text = getOfflineMessages(locale);
  const [saved, setSaved] = useState<Readonly<{ page: string; at: string }> | null>(null);

  useEffect(() => {
    if (online || !('caches' in window)) {
      return;
    }

    const page = currentPage();
    let active = true;

    void readSavedAt(page).then((at) => {
      if (active) {
        setSaved(at === null ? null : { page, at });
      }
    });

    return () => {
      active = false;
    };
  }, [online, pathname]);

  if (online) {
    return null;
  }

  const savedAt =
    saved !== null && saved.page === currentPage()
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: appConfig.timezone,
        }).format(new Date(saved.at))
      : null;

  return (
    <div role="status" className={styles.notice}>
      <p className={styles.text}>
        <strong>{text.noticeTitle}</strong> {text.noticeDescription}
      </p>

      {savedAt === null ? null : (
        <p className={styles.text}>
          {text.savedAt} <time dateTime={saved?.at}>{savedAt}</time>
        </p>
      )}
    </div>
  );
}
