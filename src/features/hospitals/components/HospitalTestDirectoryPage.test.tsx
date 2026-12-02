// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PublicNotice } from '@/features/notices/types/public-notice';
import { fetchHospitalSearch } from '@/features/search/services/fetch-hospital-search';
import { TestPlanProvider } from '@/features/test-plan/TestPlanProvider';
import type { PublicTestSummary } from '@/features/tests/types/public-test-summary';
import { preferencesConfig } from '@/shared/config/preferences';
import { searchConfig } from '@/shared/config/search';
import { getHospitalNoticesMessages } from '@/shared/i18n/get-hospital-notices-messages';
import { searchBn } from '@/shared/i18n/search.bn';
import { PreferencesProvider } from '@/shared/preferences/PreferencesProvider';

import type { PublicHospital } from '../types/public-hospital';
import { HospitalTestDirectoryPage } from './HospitalTestDirectoryPage';

vi.mock('@/features/search/services/fetch-hospital-search', () => ({
  fetchHospitalSearch: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';

const hospital = {
  hospital_id: hospitalId,
  slug: 'dhaka-medical-college-hospital',
  name_bn: 'ঢাকা মেডিকেল কলেজ হাসপাতাল — ডেমো',
  name_en: 'Dhaka Medical College Hospital — Demo',
  helpline: null,
  helpline_verified_at: null,
  is_demo: true,
  updated_at: '2026-10-21T00:00:00+00:00',
} satisfies PublicHospital;

function testSummary(index: number, nameBn: string): PublicTestSummary {
  return {
    test_id: `40000000-0000-4000-8000-00000000000${index}`,
    hospital_id: hospitalId,
    department_id: '20000000-0000-4000-8000-000000000001',
    room_id: null,
    slug: `test-${index}`,
    name_bn: nameBn,
    name_en: `Test ${index}`,
    fasting_required: null,
    cost_type: null,
    cost_amount: null,
    price_verified_at: null,
    updated_at: '2026-10-21T00:00:00+00:00',
  };
}

const ultrasound = testSummary(1, 'আল্ট্রাসনোগ্রাম');
const xray = testSummary(2, 'এক্স-রে');

function notice(
  id: number,
  titleBn: string,
  testId: string | null,
  noticeRoomId: string | null,
): PublicNotice {
  return {
    notice_id: `70000000-0000-4000-8000-00000000000${id}`,
    hospital_id: hospitalId,
    test_id: testId,
    room_id: noticeRoomId,
    title_bn: titleBn,
    title_en: `Notice ${id}`,
    message_bn: 'বার্তা',
    message_en: 'Message',
    notice_type: 'general',
    starts_at: '2026-11-21T03:00:00+00:00',
    ends_at: null,
    updated_at: '2026-11-21T03:00:00+00:00',
  };
}

const notices = [
  notice(1, 'হাসপাতাল বন্ধ', null, null),
  notice(2, 'কক্ষ বদল', null, roomId),
  notice(3, 'আল্ট্রাসনোগ্রাম বন্ধ', ultrasound.test_id, null),
];

function renderPage(
  currentNotices: readonly PublicNotice[] | null,
  currentHospital: PublicHospital = hospital,
) {
  return render(
    <PreferencesProvider>
      <TestPlanProvider>
        <HospitalTestDirectoryPage
          hospital={currentHospital}
          directory={{
            data: [ultrasound, xray],
            pagination: { page: 1, page_size: 20, has_more: false },
          }}
          notices={currentNotices}
        />
      </TestPlanProvider>
    </PreferencesProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: false,
      media: preferencesConfig.systemThemeQuery,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('HospitalTestDirectoryPage helpline', () => {
  it('shows the call link for a real hospital with a verified helpline', () => {
    renderPage([], {
      ...hospital,
      helpline: '16263',
      helpline_verified_at: '2026-11-24T18:30:00+00:00',
      is_demo: false,
    });

    expect(screen.getByRole('link', { name: /16263/ }).getAttribute('href')).toBe('tel:16263');
  });

  it('shows no call link for a demo hospital', () => {
    renderPage([], {
      ...hospital,
      helpline: '16263',
      helpline_verified_at: '2026-11-24T18:30:00+00:00',
    });

    expect(screen.queryByRole('link', { name: /16263/ })).toBeNull();
  });
});

describe('HospitalTestDirectoryPage notices', () => {
  it('shows hospital and room notices above the list and marks the test with its own notice', () => {
    const messages = getHospitalNoticesMessages('bn');

    renderPage(notices);

    const section = screen.getByRole('region', { name: messages.heading });

    expect(
      within(section)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['হাসপাতাল বন্ধ', 'কক্ষ বদল']);

    const marked = screen.getByRole('list', { name: messages.testNotices });

    expect(marked.textContent).toBe(`${messages.general} আল্ট্রাসনোগ্রাম বন্ধ`);
    expect(screen.getByText(ultrasound.name_bn).closest('li')?.contains(marked)).toBe(true);
    expect(screen.getAllByRole('list', { name: messages.testNotices })).toHaveLength(1);
  });

  it('marks a searched test with its own notice', async () => {
    const user = userEvent.setup();
    const messages = getHospitalNoticesMessages('bn');
    vi.mocked(fetchHospitalSearch).mockResolvedValue({
      data: [{ ...ultrasound, score: 100 }],
      meta: { limit: searchConfig.resultLimit, has_more: false },
    });

    renderPage(notices);

    await user.click(screen.getByRole('searchbox', { name: searchBn.label }));
    await user.paste('আল্ট্রা');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    const marked = await screen.findByRole('list', { name: messages.testNotices });

    expect(fetchHospitalSearch).toHaveBeenCalledTimes(1);
    expect(marked.textContent).toBe(`${messages.general} আল্ট্রাসনোগ্রাম বন্ধ`);
  });

  it('warns when notices could not be loaded and keeps the list usable', () => {
    renderPage(null);

    expect(screen.getByText(getHospitalNoticesMessages('bn').unavailable)).toBeDefined();
    expect(screen.getByText(ultrasound.name_bn)).toBeDefined();
    expect(screen.getByText(xray.name_bn)).toBeDefined();
  });
});
