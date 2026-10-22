// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { testDetailBn } from '@/shared/i18n/test-detail.bn';
import { testInstructionsBn } from '@/shared/i18n/test-instructions.bn';
import { testInstructionsEn } from '@/shared/i18n/test-instructions.en';

import { TestItemsDetails } from './TestItemsDetails';
import { TestPreparationDetails } from './TestPreparationDetails';
import { TestTimingDetails } from './TestTimingDetails';

const preferences = vi.hoisted(() => ({
  locale: 'bn' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: preferences.locale,
  }),
}));

type TimingInput = Parameters<typeof TestTimingDetails>[0]['test'];

const unknownTimings: TimingInput = {
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  token_required: null,
  appointment_required: null,
};

describe('test instruction sections', () => {
  beforeEach(() => {
    preferences.locale = 'bn';
  });

  afterEach(() => {
    cleanup();
  });

  it('does not interpret unknown fasting information as no', () => {
    render(<TestPreparationDetails fastingRequired={null} preparations={[]} />);

    expect(screen.getByText(testDetailBn.unknown)).toBeDefined();
    expect(screen.queryByText(testInstructionsBn.no)).toBeNull();
  });

  it.each([
    { required: true, expected: testInstructionsBn.yes },
    { required: false, expected: testInstructionsBn.no },
  ])('renders an explicit fasting requirement: $required', ({ required, expected }) => {
    render(<TestPreparationDetails fastingRequired={required} preparations={[]} />);

    expect(screen.getByText(expected)).toBeDefined();
  });

  it('renders hospital-provided Bangla preparation instructions', () => {
    render(
      <TestPreparationDetails
        fastingRequired={null}
        preparations={[
          {
            preparation_id: 'preparation-1',
            instruction_bn: 'বিভাগ থেকে নির্দেশনা নিশ্চিত করুন।',
            instruction_en: 'Confirm instructions with the department.',
            display_order: 1,
          },
        ]}
      />,
    );

    const instruction = screen.getByText('বিভাগ থেকে নির্দেশনা নিশ্চিত করুন।');

    expect(instruction.getAttribute('lang')).toBe('bn');
    expect(screen.queryByText(testInstructionsBn.preparationUnavailable)).toBeNull();
  });

  it('explains when preparation instructions are missing', () => {
    render(<TestPreparationDetails fastingRequired={null} preparations={[]} />);

    expect(screen.getByText(testInstructionsBn.preparationUnavailable)).toBeDefined();
  });

  it('preserves all unknown timings and arrangement requirements', () => {
    render(<TestTimingDetails test={unknownTimings} />);

    expect(screen.getAllByText(testDetailBn.unknown)).toHaveLength(5);
    expect(screen.queryByText(testInstructionsBn.no)).toBeNull();
  });

  it('labels Bangla fallback text correctly in the English interface', () => {
    preferences.locale = 'en';

    render(
      <TestTimingDetails
        test={{
          ...unknownTimings,
          operating_hours_bn: 'নমুনা সময়',
        }}
      />,
    );

    expect(screen.getByText(testInstructionsEn.timingHeading)).toBeDefined();
    expect(screen.getByText('নমুনা সময়').getAttribute('lang')).toBe('bn');
  });

  it('shows explicit token and appointment requirements separately', () => {
    render(
      <TestTimingDetails
        test={{
          ...unknownTimings,
          token_required: true,
          appointment_required: false,
        }}
      />,
    );

    expect(screen.getByText(testInstructionsBn.yes)).toBeDefined();
    expect(screen.getByText(testInstructionsBn.no)).toBeDefined();
    expect(screen.getAllByText(testDetailBn.unknown)).toHaveLength(3);
  });

  it('handles an empty checklist without suggesting nothing is needed', () => {
    render(<TestItemsDetails links={[]} />);

    expect(screen.getByText(testInstructionsBn.itemsUnavailable)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('renders fallback item names and safely escapes description markup', () => {
    render(
      <TestItemsDetails
        links={[
          {
            item_id: 'item-1',
            item: {
              item_id: 'item-1',
              name_bn: '',
              name_en: 'Demo prescription',
              description_bn: '<script>alert(1)</script>',
              description_en: '',
            },
          },
        ]}
      />,
    );

    expect(screen.getByText('Demo prescription').getAttribute('lang')).toBe('en');
    expect(screen.getByText('<script>alert(1)</script>')).toBeDefined();
    expect(document.querySelector('script')).toBeNull();
  });
});
