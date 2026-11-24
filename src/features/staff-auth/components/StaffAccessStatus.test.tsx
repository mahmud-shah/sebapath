// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffAccessMessages } from '@/shared/i18n/get-staff-access-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffAccess } from '../services/fetch-staff-access';
import type { StaffAccessResult } from '../types/staff-access-result';
import { StaffAccessStatus } from './StaffAccessStatus';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-access', () => ({
  fetchStaffAccess: vi.fn(),
}));

vi.mock('@/features/staff-hospitals/components/StaffHospitalList', () => ({
  StaffHospitalList: ({
    userId,
    canEditHospitals,
  }: {
    userId: string;
    canEditHospitals: boolean;
  }) => (
    <div data-testid="staff-hospital-list" data-can-edit={String(canEditHospitals)}>
      {userId}
    </div>
  ),
}));

const accessMock = vi.mocked(fetchStaffAccess);
const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';

function noAccess(id = userId): StaffAccessResult {
  return {
    status: 'resolved',
    access: {
      user_id: id,
      role: 'none',
      hospital_ids: [],
    },
  };
}

describe('StaffAccessStatus', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    accessMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while access is pending', () => {
    accessMock.mockReturnValue(new Promise<StaffAccessResult>(() => {}));

    render(<StaffAccessStatus userId={userId} onCheckState={vi.fn()} />);

    expect(
      screen.getByRole('heading', {
        name: getStaffAccessMessages('en').loadingTitle,
      }),
    ).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(accessMock).toHaveBeenCalledWith(userId, expect.any(AbortSignal));
    expect(screen.queryByTestId('staff-hospital-list')).toBeNull();
  });

  it.each(['bn', 'en'] as const)('explains missing administrative access in %s', async (locale) => {
    preferences.locale = locale;
    accessMock.mockResolvedValue(noAccess());
    const messages = getStaffAccessMessages(locale);

    render(<StaffAccessStatus userId={userId} onCheckState={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: messages.noneTitle })).toBeDefined();
    expect(screen.getByText(messages.noneDescription)).toBeDefined();
    expect(screen.queryByRole('heading', { name: messages.superTitle })).toBeNull();
    expect(screen.queryByTestId('staff-hospital-list')).toBeNull();
  });

  it('displays hospital administrator access and the assignment count', async () => {
    accessMock.mockResolvedValue({
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'hospital-admin',
        hospital_ids: [hospitalId],
      },
    });

    const messages = getStaffAccessMessages('en');

    render(<StaffAccessStatus userId={userId} onCheckState={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: messages.hospitalTitle })).toBeDefined();
    expect(screen.getByText(`${messages.hospitalCount} 1`)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Look up assignment' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Look up super admin status' })).toBeNull();
    expect(screen.getByTestId('staff-hospital-list').textContent).toBe(userId);
    expect(screen.getByTestId('staff-hospital-list').dataset.canEdit).toBe('false');
  });

  it('displays super administrator access', async () => {
    accessMock.mockResolvedValue({
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'super-admin',
        hospital_ids: [],
      },
    });

    render(<StaffAccessStatus userId={userId} onCheckState={vi.fn()} />);

    expect(
      await screen.findByRole('heading', {
        name: getStaffAccessMessages('en').superTitle,
      }),
    ).toBeDefined();
    expect(screen.getByRole('button', { name: 'Look up assignment' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Look up super admin status' })).toBeDefined();
    expect(screen.getByTestId('staff-hospital-list').textContent).toBe(userId);
    expect(screen.getByTestId('staff-hospital-list').dataset.canEdit).toBe('true');
  });

  it.each([
    ['signed-out', 'sessionTitle'],
    ['mfa-required', 'mfaTitle'],
    ['account-unavailable', 'accountTitle'],
    ['unavailable', 'unavailableTitle'],
  ] as const)('shows the %s outcome and allows rechecking', async (status, key) => {
    const user = userEvent.setup();
    const onCheckState = vi.fn();
    const messages = getStaffAccessMessages('en');
    accessMock.mockResolvedValue({ status });

    render(<StaffAccessStatus userId={userId} onCheckState={onCheckState} />);

    expect(await screen.findByRole('heading', { name: messages[key] })).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.checkAgain }));

    expect(onCheckState).toHaveBeenCalledTimes(1);
  });

  it('handles an unexpected request rejection', async () => {
    accessMock.mockRejectedValue(new Error('Unexpected failure'));

    render(<StaffAccessStatus userId={userId} onCheckState={vi.fn()} />);

    expect(
      await screen.findByRole('heading', {
        name: getStaffAccessMessages('en').unavailableTitle,
      }),
    ).toBeDefined();
  });

  it('changes language without making another access request', async () => {
    accessMock.mockResolvedValue(noAccess());
    const onCheckState = vi.fn();

    const { rerender } = render(<StaffAccessStatus userId={userId} onCheckState={onCheckState} />);

    await screen.findByRole('heading', {
      name: getStaffAccessMessages('en').noneTitle,
    });

    preferences.locale = 'bn';

    rerender(<StaffAccessStatus userId={userId} onCheckState={onCheckState} />);

    expect(
      screen.getByRole('heading', {
        name: getStaffAccessMessages('bn').noneTitle,
      }),
    ).toBeDefined();
    expect(accessMock).toHaveBeenCalledTimes(1);
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffAccessResult) => void) | undefined;

    accessMock.mockImplementation(
      () =>
        new Promise<StaffAccessResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(<StaffAccessStatus userId={userId} onCheckState={vi.fn()} />);

    const signal = accessMock.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      complete?.(noAccess());
    });

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('ignores the previous account’s response after an account change', async () => {
    let completeOld: ((result: StaffAccessResult) => void) | undefined;

    accessMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffAccessResult>((resolve) => {
            completeOld = resolve;
          }),
      )
      .mockResolvedValueOnce(noAccess(otherUserId));

    const onCheckState = vi.fn();

    const { rerender } = render(<StaffAccessStatus userId={userId} onCheckState={onCheckState} />);

    const oldSignal = accessMock.mock.calls[0]?.[1];

    rerender(<StaffAccessStatus userId={otherUserId} onCheckState={onCheckState} />);

    expect(oldSignal?.aborted).toBe(true);

    await screen.findByRole('heading', {
      name: getStaffAccessMessages('en').noneTitle,
    });

    await act(async () => {
      completeOld?.({
        status: 'resolved',
        access: {
          user_id: userId,
          role: 'super-admin',
          hospital_ids: [],
        },
      });
    });

    expect(
      screen.queryByRole('heading', {
        name: getStaffAccessMessages('en').superTitle,
      }),
    ).toBeNull();
    expect(accessMock).toHaveBeenLastCalledWith(otherUserId, expect.any(AbortSignal));
  });
});
