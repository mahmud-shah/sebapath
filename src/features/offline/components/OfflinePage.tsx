'use client';

import Link from 'next/link';

import { navigationConfig } from '@/shared/config/navigation';
import { getOfflineMessages } from '@/shared/i18n/get-offline-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';

import { reloadPage } from '../utils/reload-page';

export function OfflinePage() {
  const { locale, messages } = usePreferences();
  const text = getOfflineMessages(locale);

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <h1>{text.title}</h1>
      <p>{text.description}</p>

      <p>
        <Button onClick={reloadPage}>{text.retry}</Button>
      </p>

      <p>
        <Link href={navigationConfig.homeHref} prefetch={false}>
          {text.home}
        </Link>
      </p>
    </PageShell>
  );
}
