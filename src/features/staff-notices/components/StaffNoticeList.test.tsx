// @vitest-environment jsdom

import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffNoticeEditorMessages } from '@/shared/i18n/get-staff-notice-editor-messages';
import { getStaffNoticesMessages } from '@/shared/i18n/get-staff-notices-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffNotices } from '../services/fetch-staff-notices';
import type { StaffNoticesResult } from '../types/staff-notices-result';
import { StaffNoticeList } from './StaffNoticeList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-notices', () => ({
  fetchStaffNotices: vi.fn(),
}));

const fetchMock = vi.mocked(fetchStaffNotices);
const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

function resolved(): StaffNoticesResult {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      notices: [
        {
          notice_id: '20000000-0000-4000-8000-000000000001',
          hospital_id: hospitalId,
          test_id: null,
          room_id: null,
          title_bn: 'এক্স-রে বন্ধ',
          title_en: 'X-ray closed',
          message_bn: 'মেশিন মেরামত চলছে।',
          message_en: 'The machine is under repair.',
          notice_type: 'service_unavailable',
          starts_at: '2026-11-21T03:30:00.123456+00:00',
          ends_at: null,
          is_active: false,
          revision: 3,
        },
        {
          notice_id: '20000000-0000-4000-8000-000000000002',
          hospital_id: hospitalId,
          test_id: null,
          room_id: null,
          title_bn: 'নতুন সময়',
          title_en: 'New hours',
          message_bn: 'সময় বদলেছে।',
          message_en: 'The hours have changed.',
          notice_type: 'schedule_change',
          starts_at: '2026-11-20T20:15:00+00:00',
          ends_at: '2026-11-22T18:00:00+00:00',
          is_active: true,
          revision: 0,
        },
      ],
    },
  };
}

describe('StaffNoticeList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(resolved());
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise<StaffNoticesResult>(() => {}));

    render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe(getStaffNoticesMessages('en').loading);
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('true');
    expect(fetchMock).toHaveBeenCalledWith(userId, { hospitalId }, expect.any(AbortSignal));
  });

  it.each(['bn', 'en'] as const)(
    'shows each notice title, type, Dhaka times and status in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffNoticesMessages(locale);
      const editorMessages = getStaffNoticeEditorMessages(locale);
      const dateTime = new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Dhaka',
      });

      render(
        <StaffNoticeList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      const title = await screen.findByText(locale === 'bn' ? 'এক্স-রে বন্ধ' : 'X-ray closed');
      const [closed, hours] = screen.getAllByRole('listitem') as [HTMLElement, HTMLElement];

      expect(title.getAttribute('lang')).toBe(locale);
      expect(screen.queryByText(locale === 'bn' ? 'X-ray closed' : 'এক্স-রে বন্ধ')).toBeNull();
      expect(within(closed).getByText(editorMessages.service_unavailable)).toBeDefined();
      expect(
        within(closed).getByText(dateTime.format(new Date('2026-11-21T09:30:00+06:00'))),
      ).toBeDefined();
      expect(within(closed).getByText(messages.noEnd)).toBeDefined();
      expect(within(closed).getByText(messages.inactive)).toBeDefined();
      expect(within(hours).getByText(editorMessages.schedule_change)).toBeDefined();
      expect(
        within(hours).getByText(dateTime.format(new Date('2026-11-21T02:15:00+06:00'))),
      ).toBeDefined();
      expect(
        within(hours).getByText(dateTime.format(new Date('2026-11-23T00:00:00+06:00'))),
      ).toBeDefined();
      expect(within(hours).getByText(messages.active)).toBeDefined();
      expect(
        within(closed).getByRole('button', {
          name: `${editorMessages.edit}: ${locale === 'bn' ? 'এক্স-রে বন্ধ' : 'X-ray closed'}`,
        }),
      ).toBeDefined();
      expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('false');
    },
  );

  it('shows Dhaka times on a device set to another time zone', async () => {
    const deviceTimeZone = process.env.TZ;
    process.env.TZ = 'America/New_York';

    try {
      render(
        <StaffNoticeList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      const [closed] = (await screen.findAllByRole('listitem')) as [HTMLElement];

      expect(within(closed).getByText('Nov 21, 2026, 9:30 AM')).toBeDefined();
    } finally {
      process.env.TZ = deviceTimeZone;
    }
  });

  it('shows an empty result', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, notices: [] },
    });

    render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffNoticesMessages('en').empty)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('retries after a failed request', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({ status: 'unavailable' });

    render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: getStaffNoticesMessages('en').retry,
      }),
    );

    expect(await screen.findByText('X-ray closed')).toBeDefined();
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
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(await screen.findByText(getStaffNoticesMessages('en')[status])).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: getStaffNoticesMessages('en').checkAccess,
      }),
    );

    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it('handles an unexpected rejection', async () => {
    fetchMock.mockRejectedValue(new Error('Network failure'));

    render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffNoticesMessages('en').unavailable)).toBeDefined();
  });

  it('changes language without fetching again', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText('X-ray closed');
    preferences.locale = 'bn';

    rerender(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(
      screen.getByRole('heading', { name: getStaffNoticesMessages('bn').heading }),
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
        <StaffNoticeList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={onCheckState}
        />,
      );

      await screen.findByText('X-ray closed');
      const oldSignal = fetchMock.mock.calls[0]?.[2];
      fetchMock.mockReturnValue(new Promise<StaffNoticesResult>(() => {}));

      rerender(
        <StaffNoticeList
          canDelete={false}
          userId={nextUser}
          hospitalId={nextHospital}
          onCheckState={onCheckState}
        />,
      );

      expect(oldSignal?.aborted).toBe(true);
      expect(screen.queryByText('X-ray closed')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe(getStaffNoticesMessages('en').loading);
    },
  );

  it('ignores a previous hospital response after switching hospitals', async () => {
    let complete: ((result: StaffNoticesResult) => void) | undefined;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffNoticesResult>((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: otherHospitalId, notices: [] },
      });

    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    const oldSignal = fetchMock.mock.calls[0]?.[2];

    rerender(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={otherHospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText(getStaffNoticesMessages('en').empty);

    await act(async () => {
      complete?.(resolved());
    });

    expect(oldSignal?.aborted).toBe(true);
    expect(screen.queryByText('X-ray closed')).toBeNull();
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffNoticesResult) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<StaffNoticesResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(
      <StaffNoticeList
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
