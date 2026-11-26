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
  hospitals: Readonly<{
    heading: string;
    description: string;
    loadingTitle: string;
    loadingDescription: string;
    errorTitle: string;
    errorDescription: string;
    emptyTitle: string;
    emptyDescription: string;
    retry: string;
    demoBadge: string;
    helpline: string;
    demoTitle: string;
    demoDescription: string;
    openDirectory: string;
  }>;
  directory: Readonly<{
    heading: string;
    description: string;
    changeHospital: string;
    loadingTitle: string;
    loadingDescription: string;
    errorTitle: string;
    errorDescription: string;
    notFoundTitle: string;
    notFoundDescription: string;
    emptyTitle: string;
    emptyDescription: string;
    retry: string;
    pagination: string;
    previous: string;
    next: string;
    page: string;
  }>;
}>;
