// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffDepartmentsMessages } from '@/shared/i18n/get-staff-departments-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffDepartments } from '../services/fetch-staff-departments';
import type { StaffDepartmentsResult } from '../types/staff-departments-result';
import { StaffDepartmentList } from './StaffDepartmentList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-departments', () => ({
  fetchStaffDepartments: vi.fn(),
}));

const fetchMock = vi.mocked(fetchStaffDepartments);
const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

function resolved(): StaffDepartmentsResult {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      departments: [
        {
          department_id: '20000000-0000-4000-8000-000000000001',
          hospital_id: hospitalId,
          slug: 'pathology',
          name_bn: 'প্যাথলজি',
          name_en: 'Pathology',
          is_active: false,
          revision: 3,
        },
      ],
    },
  };
}

describe('StaffDepartmentList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(resolved());
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise<StaffDepartmentsResult>(() => {}));

    render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe(getStaffDepartmentsMessages('en').loading);
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('true');
    expect(fetchMock).toHaveBeenCalledWith(userId, { hospitalId }, expect.any(AbortSignal));
  });

  it.each(['bn', 'en'] as const)(
    'shows department names and inactive status in %s',
    async (locale) => {
      preferences.locale = locale;

      render(
        <StaffDepartmentList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await screen.findByText('Pathology');

      expect(screen.getByText('প্যাথলজি')).toBeDefined();
      expect(screen.getByText(getStaffDepartmentsMessages(locale).inactive)).toBeDefined();
      expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('false');
      expect(
        screen.getByText(locale === 'bn' ? 'প্যাথলজি' : 'Pathology').getAttribute('lang'),
      ).toBe(locale);
    },
  );

  it('shows an empty result', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, departments: [] },
    });

    render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffDepartmentsMessages('en').empty)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('retries after a failed request', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({ status: 'unavailable' });

    render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: getStaffDepartmentsMessages('en').retry,
      }),
    );

    expect(await screen.findByText('Pathology')).toBeDefined();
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
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(await screen.findByText(getStaffDepartmentsMessages('en')[status])).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: getStaffDepartmentsMessages('en').checkAccess,
      }),
    );

    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it('handles an unexpected rejection', async () => {
    fetchMock.mockRejectedValue(new Error('Network failure'));

    render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffDepartmentsMessages('en').unavailable)).toBeDefined();
  });

  it('changes language without fetching again', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText('Pathology');
    preferences.locale = 'bn';

    rerender(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(
      screen.getByRole('heading', { name: getStaffDepartmentsMessages('bn').heading }),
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
        <StaffDepartmentList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={onCheckState}
        />,
      );

      await screen.findByText('Pathology');
      const oldSignal = fetchMock.mock.calls[0]?.[2];
      fetchMock.mockReturnValue(new Promise<StaffDepartmentsResult>(() => {}));

      rerender(
        <StaffDepartmentList
          canDelete={false}
          userId={nextUser}
          hospitalId={nextHospital}
          onCheckState={onCheckState}
        />,
      );

      expect(oldSignal?.aborted).toBe(true);
      expect(screen.queryByText('Pathology')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe(
        getStaffDepartmentsMessages('en').loading,
      );
    },
  );

  it('ignores a previous hospital response after switching hospitals', async () => {
    let complete: ((result: StaffDepartmentsResult) => void) | undefined;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffDepartmentsResult>((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: otherHospitalId, departments: [] },
      });

    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    const oldSignal = fetchMock.mock.calls[0]?.[2];

    rerender(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={otherHospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText(getStaffDepartmentsMessages('en').empty);

    await act(async () => {
      complete?.(resolved());
    });

    expect(oldSignal?.aborted).toBe(true);
    expect(screen.queryByText('Pathology')).toBeNull();
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffDepartmentsResult) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<StaffDepartmentsResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(
      <StaffDepartmentList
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
