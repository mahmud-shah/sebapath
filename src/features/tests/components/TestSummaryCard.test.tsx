// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { TestPlanProvider } from '@/features/test-plan/TestPlanProvider';
import { testDetailBn } from '@/shared/i18n/test-detail.bn';
import { testDetailEn } from '@/shared/i18n/test-detail.en';
import { testPlanEn } from '@/shared/i18n/test-plan.en';

import type { PublicTestSummary } from '../types/public-test-summary';
import { TestSummaryCard } from './TestSummaryCard';

const testSummary: PublicTestSummary = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: '10000000-0000-4000-8000-000000000001',
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  slug: 'cbc',
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'CBC — Demo',
  fasting_required: null,
  cost_type: null,
  cost_amount: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00+00:00',
};

describe('TestSummaryCard', () => {
  afterEach(() => {
    cleanup();
  });

  it.each([
    { locale: 'bn' as const, action: testDetailBn.openDetails },
    { locale: 'en' as const, action: testDetailEn.openDetails },
  ])('provides a separate detail link and selection button in $locale', ({ locale, action }) => {
    render(
      <TestPlanProvider>
        <TestSummaryCard test={testSummary} locale={locale} />
      </TestPlanProvider>,
    );

    const link = screen.getByRole('link');
    const button = screen.getByRole('button');

    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(link.getAttribute('href')).toBe(
      `/hospitals/${testSummary.hospital_id}/tests/${testSummary.test_id}`,
    );
    expect(link.contains(button)).toBe(false);
    expect(button.closest('a')).toBeNull();
    expect(screen.getByText(testSummary.name_bn).getAttribute('lang')).toBe('bn');
    expect(screen.getByText(testSummary.name_en).getAttribute('lang')).toBe('en');
    expect(screen.getByText(action)).toBeDefined();
  });

  it('renders markup in test names as text', () => {
    const { container } = render(
      <TestPlanProvider>
        <TestSummaryCard
          test={{
            ...testSummary,
            name_bn: '<script>alert(1)</script>',
          }}
          locale="bn"
        />
      </TestPlanProvider>,
    );

    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>')).toBeDefined();
  });

  it('adds and removes a test without activating the details link', async () => {
    const user = userEvent.setup();

    render(
      <TestPlanProvider>
        <TestSummaryCard test={testSummary} locale="en" />
      </TestPlanProvider>,
    );

    const link = screen.getByRole('link');
    let linkClicks = 0;

    link.addEventListener('click', (event) => {
      event.preventDefault();
      linkClicks += 1;
    });

    await user.click(
      screen.getByRole('button', {
        name: `${testPlanEn.add} ${testSummary.name_en}`,
      }),
    );

    await user.click(
      screen.getByRole('button', {
        name: `${testPlanEn.remove} ${testSummary.name_en}`,
      }),
    );

    expect(
      screen.getByRole('button', {
        name: `${testPlanEn.add} ${testSummary.name_en}`,
      }),
    ).toBeDefined();
    expect(linkClicks).toBe(0);
  });

  it('prevents adding a card from another hospital to the current plan', async () => {
    const user = userEvent.setup();

    const otherTest: PublicTestSummary = {
      ...testSummary,
      hospital_id: '10000000-0000-4000-8000-000000000002',
      test_id: '40000000-0000-4000-8000-000000000002',
      name_en: 'Other hospital test',
    };

    render(
      <TestPlanProvider>
        <TestSummaryCard test={testSummary} locale="en" />
        <TestSummaryCard test={otherTest} locale="en" />
      </TestPlanProvider>,
    );

    await user.click(
      screen.getByRole('button', {
        name: `${testPlanEn.add} ${testSummary.name_en}`,
      }),
    );

    expect(
      screen
        .getByRole('button', {
          name: `${testPlanEn.add} ${otherTest.name_en}`,
        })
        .hasAttribute('disabled'),
    ).toBe(true);

    expect(
      screen.getByRole('button', {
        name: `${testPlanEn.remove} ${testSummary.name_en}`,
      }),
    ).toBeDefined();
  });
});
