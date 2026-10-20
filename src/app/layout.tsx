import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { appConfig } from '@/shared/config/app';
import { bn } from '@/shared/i18n/bn';

import './globals.css';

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
    <html lang={appConfig.defaultLocale}>
      <body>{children}</body>
    </html>
  );
}
