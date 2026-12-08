// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffRoomsMessages } from '@/shared/i18n/get-staff-rooms-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffRooms } from '../services/fetch-staff-rooms';
import type { StaffRoomsResult } from '../types/staff-rooms-result';
import { StaffRoomList } from './StaffRoomList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-rooms', () => ({
  fetchStaffRooms: vi.fn(),
}));

const fetchMock = vi.mocked(fetchStaffRooms);
const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

function resolved(): StaffRoomsResult {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      rooms: [
        {
          room_id: '30000000-0000-4000-8000-000000000001',
          hospital_id: hospitalId,
          department_id: null,
          slug: 'sample-room',
          name_bn: 'নমুনা সংগ্রহ কক্ষ',
          name_en: 'Sample Collection Room',
          building_name_bn: 'প্রধান ভবন',
          building_name_en: 'Main Building',
          floor_number: 0,
          floor_label_bn: 'নিচতলা',
          floor_label_en: 'Ground Floor',
          room_number: '101',
          landmark_bn: null,
          landmark_en: null,
          directions_bn: null,
          directions_en: null,
          is_active: false,
          map_latitude: null,
          map_longitude: null,
          map_target_type: null,
          map_verified_at: null,
          revision: 3,
        },
      ],
    },
  };
}

describe('StaffRoomList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(resolved());
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise<StaffRoomsResult>(() => {}));

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe(getStaffRoomsMessages('en').loading);
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('true');
    expect(fetchMock).toHaveBeenCalledWith(userId, { hospitalId }, expect.any(AbortSignal));
  });

  it.each(['bn', 'en'] as const)(
    'shows room names, location and inactive status in %s',
    async (locale) => {
      preferences.locale = locale;

      render(
        <StaffRoomList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await screen.findByText('Sample Collection Room');

      expect(screen.getByText('নমুনা সংগ্রহ কক্ষ')).toBeDefined();
      expect(screen.getByText(getStaffRoomsMessages(locale).inactive)).toBeDefined();
      expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('false');
      expect(
        screen
          .getByText(locale === 'bn' ? 'নমুনা সংগ্রহ কক্ষ' : 'Sample Collection Room')
          .getAttribute('lang'),
      ).toBe(locale);

      const location = screen.getByText(
        locale === 'bn'
          ? 'প্রধান ভবন, নিচতলা, কক্ষ নম্বর 101'
          : 'Main Building, Ground Floor, Room 101',
      );

      expect(location.getAttribute('lang')).toBe(locale);
    },
  );

  it('shows an empty result', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, rooms: [] },
    });

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffRoomsMessages('en').empty)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('retries after a failed request', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({ status: 'unavailable' });

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: getStaffRoomsMessages('en').retry,
      }),
    );

    expect(await screen.findByText('Sample Collection Room')).toBeDefined();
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
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(await screen.findByText(getStaffRoomsMessages('en')[status])).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: getStaffRoomsMessages('en').checkAccess,
      }),
    );

    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it('handles an unexpected rejection', async () => {
    fetchMock.mockRejectedValue(new Error('Network failure'));

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffRoomsMessages('en').unavailable)).toBeDefined();
  });

  it('changes language without fetching again', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText('Sample Collection Room');
    preferences.locale = 'bn';

    rerender(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(
      screen.getByRole('heading', { name: getStaffRoomsMessages('bn').heading }),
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
        <StaffRoomList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={onCheckState}
        />,
      );

      await screen.findByText('Sample Collection Room');
      const oldSignal = fetchMock.mock.calls[0]?.[2];
      fetchMock.mockReturnValue(new Promise<StaffRoomsResult>(() => {}));

      rerender(
        <StaffRoomList
          canDelete={false}
          userId={nextUser}
          hospitalId={nextHospital}
          onCheckState={onCheckState}
        />,
      );

      expect(oldSignal?.aborted).toBe(true);
      expect(screen.queryByText('Sample Collection Room')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe(getStaffRoomsMessages('en').loading);
    },
  );

  it('ignores a previous hospital response after switching hospitals', async () => {
    let complete: ((result: StaffRoomsResult) => void) | undefined;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffRoomsResult>((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: otherHospitalId, rooms: [] },
      });

    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    const oldSignal = fetchMock.mock.calls[0]?.[2];

    rerender(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={otherHospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText(getStaffRoomsMessages('en').empty);

    await act(async () => {
      complete?.(resolved());
    });

    expect(oldSignal?.aborted).toBe(true);
    expect(screen.queryByText('Sample Collection Room')).toBeNull();
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffRoomsResult) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<StaffRoomsResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(
      <StaffRoomList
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
