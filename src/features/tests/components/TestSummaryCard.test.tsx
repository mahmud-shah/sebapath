// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import type { PublicNotice } from '@/features/notices/types/public-notice';
import { TestPlanProvider } from '@/features/test-plan/TestPlanProvider';
import { getHospitalNoticesMessages } from '@/shared/i18n/get-hospital-notices-messages';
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
    window.sessionStorage.clear();
  });

  it.each(['bn', 'en'] as const)('marks the card with its notices in %s', (locale) => {
    const messages = getHospitalNoticesMessages(locale);
    const notice: PublicNotice = {
      notice_id: '70000000-0000-4000-8000-000000000001',
      hospital_id: testSummary.hospital_id,
      test_id: testSummary.test_id,
      room_id: null,
      title_bn: 'সিবিসি বন্ধ',
      title_en: 'CBC closed',
      message_bn: 'মেশিন মেরামত চলছে।',
      message_en: 'The machine is under repair.',
      notice_type: 'service_unavailable',
      starts_at: '2026-11-21T03:00:00+00:00',
      ends_at: null,
      updated_at: '2026-11-21T03:00:00+00:00',
    };

    render(
      <TestPlanProvider>
        <TestSummaryCard
          test={testSummary}
          locale={locale}
          notices={[
            notice,
            {
              ...notice,
              notice_id: '70000000-0000-4000-8000-000000000002',
              notice_type: 'relocation',
              title_bn: 'কক্ষ বদল',
              title_en: 'Room moved',
            },
          ]}
        />
      </TestPlanProvider>,
    );

    const list = screen.getByRole('list', { name: messages.testNotices });
    const items = Array.from(list.querySelectorAll('li'));

    expect(items.map((item) => item.textContent)).toEqual(
      locale === 'bn'
        ? [`${messages.service_unavailable} সিবিসি বন্ধ`, `${messages.relocation} কক্ষ বদল`]
        : [`${messages.service_unavailable} CBC closed`, `${messages.relocation} Room moved`],
    );
    expect(items[0]?.querySelector('[lang]')?.getAttribute('lang')).toBe(locale);
    expect(screen.getByRole('link').contains(list)).toBe(false);
  });

  it('shows no notice list without notices', () => {
    render(
      <TestPlanProvider>
        <TestSummaryCard test={testSummary} locale="en" />
      </TestPlanProvider>,
    );

    expect(screen.queryByRole('list')).toBeNull();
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
