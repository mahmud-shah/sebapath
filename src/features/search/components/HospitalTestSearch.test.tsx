// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PublicNotice } from '@/features/notices/types/public-notice';
import { searchConfig } from '@/shared/config/search';
import { getHospitalNoticesMessages } from '@/shared/i18n/get-hospital-notices-messages';
import { searchBn } from '@/shared/i18n/search.bn';

import { fetchHospitalSearch } from '../services/fetch-hospital-search';
import type { SearchResults } from '../types/search-results';
import { HospitalTestSearch } from './HospitalTestSearch';
import { TestPlanProvider } from '@/features/test-plan/TestPlanProvider';
import { testPlanBn } from '@/shared/i18n/test-plan.bn';

vi.mock('../services/fetch-hospital-search', () => ({
  fetchHospitalSearch: vi.fn(),
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: 'bn',
  }),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const searchMock = vi.mocked(fetchHospitalSearch);

const emptyResults: SearchResults = {
  data: [],
  meta: {
    limit: searchConfig.resultLimit,
    has_more: false,
  },
};

const matchingResults: SearchResults = {
  data: [
    {
      test_id: '40000000-0000-4000-8000-000000000001',
      hospital_id: hospitalId,
      department_id: '20000000-0000-4000-8000-000000000001',
      room_id: null,
      slug: 'cbc-demo',
      name_bn: 'সিবিসি — ডেমো',
      name_en: 'CBC — Demo',
      fasting_required: null,
      cost_type: null,
      cost_amount: null,
      price_verified_at: null,
      updated_at: '2026-10-21T00:00:00+00:00',
      score: 100,
    },
  ],
  meta: {
    limit: searchConfig.resultLimit,
    has_more: false,
  },
};

function renderSearch(notices: readonly PublicNotice[] = []) {
  return render(
    <TestPlanProvider>
      <HospitalTestSearch hospitalId={hospitalId} notices={notices}>
        <p>Directory content</p>
      </HospitalTestSearch>
    </TestPlanProvider>,
  );
}

describe('HospitalTestSearch', () => {
  beforeEach(() => {
    searchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it('keeps a selected test when search results are cleared and loaded again', async () => {
    const user = userEvent.setup();
    searchMock.mockResolvedValue(matchingResults);

    renderSearch();

    const input = screen.getByRole('searchbox', { name: searchBn.label });

    await user.type(input, 'cbc');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    await user.click(
      await screen.findByRole('button', {
        name: `${testPlanBn.add} সিবিসি — ডেমো`,
      }),
    );

    expect(
      screen.getByRole('button', {
        name: `${testPlanBn.remove} সিবিসি — ডেমো`,
      }),
    ).toBeDefined();

    await user.click(screen.getByRole('button', { name: searchBn.clear }));

    expect(screen.getByText('Directory content')).toBeDefined();

    await user.type(input, 'cbc');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(
      await screen.findByRole('button', {
        name: `${testPlanBn.remove} সিবিসি — ডেমো`,
      }),
    ).toBeDefined();
  });

  it('waits for submission, then displays matching tests', async () => {
    const user = userEvent.setup();
    searchMock.mockResolvedValue(matchingResults);

    renderSearch();

    await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'CBC');

    expect(searchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Directory content')).toBeDefined();

    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(await screen.findByText('সিবিসি — ডেমো')).toBeDefined();
    expect(screen.queryByText('Directory content')).toBeNull();

    expect(searchMock).toHaveBeenCalledWith(hospitalId, 'cbc', expect.any(AbortSignal));
  });

  it('marks a matching test with its own notices only', async () => {
    const user = userEvent.setup();
    searchMock.mockResolvedValue(matchingResults);
    const notice: PublicNotice = {
      notice_id: '70000000-0000-4000-8000-000000000001',
      hospital_id: hospitalId,
      test_id: '40000000-0000-4000-8000-000000000001',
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

    renderSearch([
      notice,
      {
        ...notice,
        notice_id: '70000000-0000-4000-8000-000000000002',
        title_bn: 'অন্য পরীক্ষা',
        test_id: '40000000-0000-4000-8000-000000000002',
      },
      {
        ...notice,
        notice_id: '70000000-0000-4000-8000-000000000003',
        title_bn: 'সাধারণ নোটিশ',
        test_id: null,
      },
    ]);

    await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    const notices = await screen.findByRole('list', {
      name: getHospitalNoticesMessages('bn').testNotices,
    });

    expect(notices.textContent).toBe(
      `${getHospitalNoticesMessages('bn').service_unavailable} সিবিসি বন্ধ`,
    );
  });

  it('shows an empty state and restores the directory when cleared', async () => {
    const user = userEvent.setup();
    searchMock.mockResolvedValue(emptyResults);

    renderSearch();

    const input = screen.getByRole('searchbox', { name: searchBn.label });

    await user.type(input, 'unknown');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(await screen.findByText(searchBn.emptyTitle)).toBeDefined();

    await user.click(screen.getByRole('button', { name: searchBn.clear }));

    expect(screen.getByText('Directory content')).toBeDefined();
    expect(screen.queryByText(searchBn.emptyTitle)).toBeNull();
    expect(document.activeElement).toBe(input);
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('rejects punctuation-only input without sending a request', async () => {
    const user = userEvent.setup();

    renderSearch();

    const input = screen.getByRole('searchbox', { name: searchBn.label });

    await user.type(input, '---');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(screen.getByText(searchBn.invalid)).toBeDefined();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('keeps the directory visible when an empty search is submitted', async () => {
    const user = userEvent.setup();

    renderSearch();

    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(screen.getByText('Directory content')).toBeDefined();
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('offers retry after a failed request', async () => {
    const user = userEvent.setup();

    searchMock
      .mockRejectedValueOnce(new Error('NETWORK_ERROR'))
      .mockResolvedValueOnce(matchingResults);

    renderSearch();

    await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(await screen.findByText(searchBn.errorTitle)).toBeDefined();

    await user.click(screen.getByRole('button', { name: searchBn.retry }));

    expect(await screen.findByText('সিবিসি — ডেমো')).toBeDefined();
    expect(searchMock).toHaveBeenCalledTimes(2);
  });

  it('cancels a pending search when cleared and ignores its late response', async () => {
    const user = userEvent.setup();
    let completeSearch: ((result: SearchResults) => void) | undefined;

    searchMock.mockImplementation(
      () =>
        new Promise<SearchResults>((resolve) => {
          completeSearch = resolve;
        }),
    );

    renderSearch();

    await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    await waitFor(() => {
      expect(searchMock).toHaveBeenCalledTimes(1);
    });

    const signal = searchMock.mock.calls[0]?.[2];

    expect(signal?.aborted).toBe(false);

    await user.click(screen.getByRole('button', { name: searchBn.clear }));

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      completeSearch?.(matchingResults);
    });

    expect(screen.getByText('Directory content')).toBeDefined();
    expect(screen.queryByText('সিবিসি — ডেমো')).toBeNull();
  });

  it('explains when additional matches exist', async () => {
    const user = userEvent.setup();

    searchMock.mockResolvedValue({
      ...matchingResults,
      meta: {
        limit: searchConfig.resultLimit,
        has_more: true,
      },
    });

    renderSearch();

    await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'blood');
    await user.click(screen.getByRole('button', { name: searchBn.submit }));

    expect(await screen.findByText(searchBn.moreTitle)).toBeDefined();
    expect(screen.getByText(searchBn.moreDescription)).toBeDefined();
  });

  describe('while offline', () => {
    function setOnline(value: boolean) {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
      act(() => {
        window.dispatchEvent(new Event(value ? 'online' : 'offline'));
      });
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('explains that search needs a connection and keeps the saved list', async () => {
      const user = userEvent.setup();

      renderSearch();
      setOnline(false);
      await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
      await user.click(screen.getByRole('button', { name: searchBn.submit }));

      expect(screen.getByRole('status').textContent).toContain(searchBn.offlineTitle);
      expect(screen.getByText(searchBn.offlineDescription)).toBeDefined();
      expect(screen.getByText('Directory content')).toBeDefined();
      expect(searchMock).not.toHaveBeenCalled();
      expect(
        (screen.getByRole('searchbox', { name: searchBn.label }) as HTMLInputElement).value,
      ).toBe('cbc');
    });

    it('replaces earlier results with the saved list', async () => {
      const user = userEvent.setup();
      searchMock.mockResolvedValue(matchingResults);

      renderSearch();
      await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
      await user.click(screen.getByRole('button', { name: searchBn.submit }));
      expect(await screen.findByText('সিবিসি — ডেমো')).toBeDefined();

      setOnline(false);
      await user.click(screen.getByRole('button', { name: searchBn.submit }));

      expect(screen.getByText('Directory content')).toBeDefined();
      expect(screen.queryByText('সিবিসি — ডেমো')).toBeNull();
      expect(searchMock).toHaveBeenCalledTimes(1);
    });

    it('hides the message when the connection returns or the search is cleared', async () => {
      const user = userEvent.setup();

      renderSearch();
      setOnline(false);
      await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
      await user.click(screen.getByRole('button', { name: searchBn.submit }));
      setOnline(true);

      expect(screen.queryByText(searchBn.offlineTitle)).toBeNull();

      setOnline(false);
      expect(screen.getByText(searchBn.offlineTitle)).toBeDefined();

      await user.click(screen.getByRole('button', { name: searchBn.clear }));

      expect(screen.queryByText(searchBn.offlineTitle)).toBeNull();
    });

    it('searches normally once back online', async () => {
      const user = userEvent.setup();
      searchMock.mockResolvedValue(emptyResults);

      renderSearch();
      setOnline(false);
      await user.type(screen.getByRole('searchbox', { name: searchBn.label }), 'cbc');
      await user.click(screen.getByRole('button', { name: searchBn.submit }));
      setOnline(true);
      await user.click(screen.getByRole('button', { name: searchBn.submit }));

      expect(await screen.findByText(searchBn.emptyTitle)).toBeDefined();
      expect(searchMock).toHaveBeenCalledTimes(1);
    });
  });
});
