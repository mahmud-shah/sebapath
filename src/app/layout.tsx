import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { appConfig } from '@/shared/config/app';
import { bn } from '@/shared/i18n/bn';
import { PreferencesProvider } from '@/shared/preferences/PreferencesProvider';
import { getPreferenceInitializationScript } from '@/shared/preferences/utils/get-preference-initialization-script';

import '@fontsource-variable/noto-sans-bengali/wght.css';
import './globals.css';
import { OfflineNotice } from '@/features/offline/components/OfflineNotice';
import { OfflineSupport } from '@/features/offline/components/OfflineSupport';
import { TestPlanProvider } from '@/features/test-plan/TestPlanProvider';

export const metadata: Metadata = {
  title: bn.metadata.title,
  description: bn.metadata.description,
  robots: {
    index: false,
    follow: false,
  },
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang={appConfig.defaultLocale} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: getPreferenceInitializationScript(),
          }}
        />
      </head>

      <body>
        <PreferencesProvider>
          <OfflineNotice />
          <TestPlanProvider>{children}</TestPlanProvider>
          <OfflineSupport />
        </PreferencesProvider>
      </body>
    </html>
  );
}
