'use client';

import Link from 'next/link';

import { navigationConfig } from '@/shared/config/navigation';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';

export default function HospitalTestsNotFound() {
  const { messages } = usePreferences();

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <h1>{messages.directory.notFoundTitle}</h1>
      <p>{messages.directory.notFoundDescription}</p>

      <p>
        <Link href={navigationConfig.homeHref} prefetch={false}>
          {messages.directory.changeHospital}
        </Link>
      </p>
    </PageShell>
  );
}
