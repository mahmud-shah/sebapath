import type { Messages } from '@/shared/i18n/types';

export const en = {
  metadata: {
    title: 'Sebapath',
    description: 'Diagnostic-test information and directions for government hospitals.',
  },
  setup: {
    brand: 'Sebapath',
    heading: 'Project foundation',
    description: 'The foundation of a Bangla-first, mobile-friendly web app is being built.',
    status: 'Phase 0: setup verification',
    notice:
      'Development version. No verified hospital information or medical instructions are provided.',
    privacy: 'This page does not collect personal patient information.',
  },
} as const satisfies Messages;
