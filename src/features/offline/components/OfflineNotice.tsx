'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { appConfig } from '@/shared/config/app';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import { getOfflineMessages } from '@/shared/i18n/get-offline-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';

import { readSavedAt } from '../utils/read-saved-at';
import { readServedCopy } from '../utils/read-served-copy';
import styles from './OfflineNotice.module.css';

type SavedCopy = Readonly<{ page: string; at: string }>;

function currentPage(): string {
  return window.location.href.split('#')[0] ?? window.location.href;
}

export function OfflineNotice() {
  const online = useOnlineStatus();
  const pathname = usePathname();
  const { locale } = usePreferences();
  const text = getOfflineMessages(locale);
  const [saved, setSaved] = useState<SavedCopy | null>(null);
  const [served, setServed] = useState<SavedCopy | null>(null);
  const [servedPath, setServedPath] = useState(pathname);

  if (pathname !== servedPath) {
    setServedPath(pathname);
    setServed(null);
  }

  useEffect(() => {
    const page = currentPage();

    void readServedCopy().then((at) => {
      if (at !== null) {
        setServed({ page, at });
      }
    });
  }, []);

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

  const servedCopy = served !== null && served.page === currentPage() ? served : null;

  if (online && servedCopy === null) {
    return null;
  }

  const copy = !online && saved !== null && saved.page === currentPage() ? saved : servedCopy;
  const savedAt =
    copy === null
      ? null
      : new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: appConfig.timezone,
        }).format(new Date(copy.at));

  return (
    <div role="status" className={styles.notice}>
      <p className={styles.text}>
        <strong>{online ? text.noConnectionTitle : text.noticeTitle}</strong>{' '}
        {text.noticeDescription}
      </p>

      {savedAt === null ? null : (
        <p className={styles.text}>
          {text.savedAt} <time dateTime={copy?.at}>{savedAt}</time>
        </p>
      )}
    </div>
  );
}
