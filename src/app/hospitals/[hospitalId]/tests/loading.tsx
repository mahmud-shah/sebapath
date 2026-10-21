'use client';

import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

export default function HospitalTestsLoading() {
  const { messages } = usePreferences();

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <StatusMessage
        title={messages.directory.loadingTitle}
        description={messages.directory.loadingDescription}
        live="polite"
        headingLevel={2}
      />
    </PageShell>
  );
}
