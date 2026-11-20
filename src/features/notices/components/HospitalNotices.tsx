'use client';

import { useId } from 'react';

import { appConfig } from '@/shared/config/app';
import { getHospitalNoticesMessages } from '@/shared/i18n/get-hospital-notices-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import type { PublicNotice } from '../types/public-notice';
import styles from './HospitalNotices.module.css';

type HospitalNoticesProps = Readonly<{
  notices: readonly PublicNotice[] | null;
}>;

const noticeTypes = ['general', 'service_unavailable', 'schedule_change', 'relocation'] as const;

function typeOf(value: string) {
  return noticeTypes.find((type) => type === value) ?? 'general';
}

export function HospitalNotices({ notices }: HospitalNoticesProps) {
  const { locale } = usePreferences();
  const messages = getHospitalNoticesMessages(locale);
  const headingId = useId();

  if (notices === null) {
    return (
      <StatusMessage title={messages.heading} description={messages.unavailable} tone="warning" />
    );
  }

  if (notices.length === 0) {
    return null;
  }

  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: appConfig.timezone,
  });

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {messages.heading}
      </h2>

      <ul className={styles.list}>
        {notices.map((notice) => (
          <li key={notice.notice_id}>
            <Card tone="notice">
              <p className={styles.type}>{messages[typeOf(notice.notice_type)]}</p>

              <h3 lang={locale} className={styles.title}>
                {locale === 'bn' ? notice.title_bn : notice.title_en}
              </h3>

              <p lang={locale} className={styles.message}>
                {locale === 'bn' ? notice.message_bn : notice.message_en}
              </p>

              {notice.ends_at === null ? null : (
                <p className={styles.until}>
                  {messages.until}{' '}
                  <time dateTime={notice.ends_at}>{dateTime.format(new Date(notice.ends_at))}</time>
                </p>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
