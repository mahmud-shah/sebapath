'use client';

import Link from 'next/link';

import { navigationConfig } from '@/shared/config/navigation';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';

import styles from './TestDetail.module.css';

type TestDetailFeedbackProps = Readonly<{
  variant: 'loading' | 'error' | 'missing';
}>;

export function TestDetailFeedback({ variant }: TestDetailFeedbackProps) {
  const { locale, messages } = usePreferences();
  const detailMessages = getTestDetailMessages(locale);

  const content = {
    loading: {
      title: detailMessages.loadingTitle,
      description: detailMessages.loadingDescription,
    },
    error: {
      title: detailMessages.errorTitle,
      description: detailMessages.errorDescription,
    },
    missing: {
      title: detailMessages.missingTitle,
      description: detailMessages.missingDescription,
    },
  }[variant];

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <h1 className={styles.heading}>{content.title}</h1>

      <p role={variant === 'loading' ? 'status' : undefined}>{content.description}</p>

      {variant !== 'loading' ? (
        <div className={styles.actions}>
          {variant === 'error' ? (
            <Button type="button" onClick={() => window.location.reload()}>
              {detailMessages.retry}
            </Button>
          ) : null}

          <Link href={navigationConfig.homeHref} prefetch={false} className={styles.mapLink}>
            {messages.directory.changeHospital}
          </Link>
        </div>
      ) : null}
    </PageShell>
  );
}
