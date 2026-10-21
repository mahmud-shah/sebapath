'use client';

import Link from 'next/link';

import { navigationConfig } from '@/shared/config/navigation';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

export default function HospitalTestsError() {
  const { messages } = usePreferences();

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <h1>{messages.directory.errorTitle}</h1>

      <StatusMessage
        title={messages.directory.errorDescription}
        tone="error"
        action={
          <Button onClick={() => window.location.reload()}>{messages.directory.retry}</Button>
        }
      />

      <p>
        <Link href={navigationConfig.homeHref} prefetch={false}>
          {messages.directory.changeHospital}
        </Link>
      </p>
    </PageShell>
  );
}
