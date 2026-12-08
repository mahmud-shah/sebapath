// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffChecklistItemsMessages } from '@/shared/i18n/get-staff-checklist-items-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffChecklistItems } from '../services/fetch-staff-checklist-items';
import type { StaffChecklistItemsResult } from '../types/staff-checklist-items-result';
import { StaffChecklistItemList } from './StaffChecklistItemList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-checklist-items', () => ({
  fetchStaffChecklistItems: vi.fn(),
}));

const fetchMock = vi.mocked(fetchStaffChecklistItems);
const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

function resolved(): StaffChecklistItemsResult {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      items: [
        {
          item_id: '20000000-0000-4000-8000-000000000001',
          hospital_id: hospitalId,
          slug: 'national-id-card',
          name_bn: 'জাতীয় পরিচয়পত্র',
          name_en: 'National ID card',
          description_bn: null,
          description_en: null,
          is_active: false,
          revision: 3,
        },
      ],
    },
  };
}

describe('StaffChecklistItemList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(resolved());
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise<StaffChecklistItemsResult>(() => {}));

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe(
      getStaffChecklistItemsMessages('en').loading,
    );
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('true');
    expect(fetchMock).toHaveBeenCalledWith(userId, { hospitalId }, expect.any(AbortSignal));
  });

  it.each(['bn', 'en'] as const)('shows item names and inactive status in %s', async (locale) => {
    preferences.locale = locale;

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await screen.findByText('National ID card');

    expect(screen.getByText('জাতীয় পরিচয়পত্র')).toBeDefined();
    expect(screen.getByText(getStaffChecklistItemsMessages(locale).inactive)).toBeDefined();
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('false');
    expect(
      screen
        .getByText(locale === 'bn' ? 'জাতীয় পরিচয়পত্র' : 'National ID card')
        .getAttribute('lang'),
    ).toBe(locale);
  });

  it('shows an empty result', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, items: [] },
    });

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffChecklistItemsMessages('en').empty)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('retries after a failed request', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({ status: 'unavailable' });

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: getStaffChecklistItemsMessages('en').retry,
      }),
    );

    expect(await screen.findByText('National ID card')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    'invalid',
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('offers an account recheck for %s', async (status) => {
    const user = userEvent.setup();
    const onCheckState = vi.fn();
    fetchMock.mockResolvedValue({ status });

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(await screen.findByText(getStaffChecklistItemsMessages('en')[status])).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: getStaffChecklistItemsMessages('en').checkAccess,
      }),
    );

    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it('handles an unexpected rejection', async () => {
    fetchMock.mockRejectedValue(new Error('Network failure'));

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffChecklistItemsMessages('en').unavailable)).toBeDefined();
  });

  it('changes language without fetching again', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText('National ID card');
    preferences.locale = 'bn';

    rerender(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(
      screen.getByRole('heading', { name: getStaffChecklistItemsMessages('bn').heading }),
    ).toBeDefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([
    ['hospital', userId, otherHospitalId],
    ['account', otherUserId, hospitalId],
  ] as const)(
    'clears loaded data immediately after a %s change',
    async (_kind, nextUser, nextHospital) => {
      const onCheckState = vi.fn();
      const { rerender } = render(
        <StaffChecklistItemList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={onCheckState}
        />,
      );

      await screen.findByText('National ID card');
      const oldSignal = fetchMock.mock.calls[0]?.[2];
      fetchMock.mockReturnValue(new Promise<StaffChecklistItemsResult>(() => {}));

      rerender(
        <StaffChecklistItemList
          canDelete={false}
          userId={nextUser}
          hospitalId={nextHospital}
          onCheckState={onCheckState}
        />,
      );

      expect(oldSignal?.aborted).toBe(true);
      expect(screen.queryByText('National ID card')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe(
        getStaffChecklistItemsMessages('en').loading,
      );
    },
  );

  it('ignores a previous hospital response after switching hospitals', async () => {
    let complete: ((result: StaffChecklistItemsResult) => void) | undefined;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffChecklistItemsResult>((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: otherHospitalId, items: [] },
      });

    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    const oldSignal = fetchMock.mock.calls[0]?.[2];

    rerender(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={otherHospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText(getStaffChecklistItemsMessages('en').empty);

    await act(async () => {
      complete?.(resolved());
    });

    expect(oldSignal?.aborted).toBe(true);
    expect(screen.queryByText('National ID card')).toBeNull();
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffChecklistItemsResult) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<StaffChecklistItemsResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    const signal = fetchMock.mock.calls[0]?.[2];
    unmount();

    await act(async () => {
      complete?.(resolved());
    });

    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole('region')).toBeNull();
  });
});
