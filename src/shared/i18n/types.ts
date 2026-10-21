import type { appConfig } from '@/shared/config/app';

export type Locale = (typeof appConfig.locales)[number];

export type Messages = Readonly<{
  metadata: Readonly<{
    title: string;
    description: string;
  }>;
  setup: Readonly<{
    brand: string;
    heading: string;
    description: string;
    status: string;
    notice: string;
    privacy: string;
  }>;
  preferences: Readonly<{
    language: string;
    theme: string;
    bn: string;
    en: string;
    light: string;
    dark: string;
    system: string;
  }>;
  navigation: Readonly<{
    skipToContent: string;
    home: string;
  }>;
}>;
