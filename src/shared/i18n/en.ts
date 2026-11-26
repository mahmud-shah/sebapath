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
  hospitals: {
    heading: 'Choose your hospital',
    description: 'Select the hospital where you will have your tests to see its test directory.',
    loadingTitle: 'Loading hospitals',
    loadingDescription: 'Please wait a moment.',
    errorTitle: 'Could not load hospitals',
    errorDescription: 'The list is unavailable right now. Check your connection and try again.',
    emptyTitle: 'No hospitals are available right now',
    emptyDescription:
      'Hospitals will appear here when their information is published. Please try again later.',
    retry: 'Try again',
    demoBadge: 'Demo',
    helpline: 'Helpline',
    demoTitle: 'Sample information—please take care',
    demoDescription:
      'Hospitals marked Demo contain information for testing the app only. Do not use it for hospital visits, payments, or test preparation.',
    openDirectory: 'View test directory',
  },
  directory: {
    heading: 'Test directory',
    description: 'Match the test names here with the names on your prescription.',
    changeHospital: 'Change hospital',
    loadingTitle: 'Loading tests',
    loadingDescription: 'Getting information for the selected hospital.',
    errorTitle: 'Could not load the test directory',
    errorDescription: 'There is a temporary problem. Try again or return to the hospital list.',
    notFoundTitle: 'This directory was not found',
    notFoundDescription:
      'The hospital is unavailable or the address is invalid. Please choose a hospital again.',
    emptyTitle: 'No tests were found on this page',
    emptyDescription: 'Check the previous page or return to the hospital list.',
    retry: 'Try again',
    pagination: 'Test directory pages',
    previous: 'Previous page',
    next: 'Next page',
    page: 'Page',
  },
} as const satisfies Messages;
