'use client';

import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';

import { SetupScreen } from './SetupScreen';

export function SetupPage() {
  const { messages } = usePreferences();

  return (
    <SetupScreen
      messages={messages.setup}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
    />
  );
}
