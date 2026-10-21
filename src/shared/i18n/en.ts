import type { Messages } from '@/shared/i18n/types';

export const en = {
  metadata: {
    title: 'Sebapath',
    description: 'Diagnostic-test information and directions for government hospitals.',
  },
  setup: {
    brand: 'Sebapath',
    heading: 'Test information and directions, together.',
    description:
      'Sebapath is being built to help you find the right department, understand test preparation, and know what to bring to a government hospital.',
    status: 'Development version',
    notice:
      'Hospital selection and test information screens are not available yet. Sample data is unverified. Follow hospital instructions for medical care and test preparation.',
    privacy: 'This page does not collect personal patient information.',
  },
  preferences: {
    language: 'Language',
    theme: 'Appearance',
    bn: 'বাংলা',
    en: 'English',
    light: 'Light',
    dark: 'Dark',
    system: 'Use device setting',
  },
  navigation: {
    skipToContent: 'Skip to main content',
    home: 'Go to start',
  },
} as const satisfies Messages;
