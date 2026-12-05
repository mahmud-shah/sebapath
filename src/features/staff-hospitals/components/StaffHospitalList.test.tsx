// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchHospitalAdmins } from '@/features/staff-admin/services/fetch-hospital-admins';
import { fetchStaffInvites } from '@/features/staff-invites/services/fetch-staff-invites';
import type { HospitalAdminsResult } from '@/features/staff-admin/types/hospital-admin-directory';
import { fetchStaffChecklistItems } from '@/features/staff-checklist-items/services/fetch-staff-checklist-items';
import type { StaffChecklistItemsResult } from '@/features/staff-checklist-items/types/staff-checklist-items-result';
import { fetchStaffDepartments } from '@/features/staff-departments/services/fetch-staff-departments';
import type { StaffDepartmentsResult } from '@/features/staff-departments/types/staff-departments-result';
import { fetchStaffNotices } from '@/features/staff-notices/services/fetch-staff-notices';
import type { StaffNoticesResult } from '@/features/staff-notices/types/staff-notices-result';
import { fetchStaffReports } from '@/features/staff-reports/services/fetch-staff-reports';
import type { StaffReportsResult } from '@/features/staff-reports/types/staff-reports';
import { fetchStaffRooms } from '@/features/staff-rooms/services/fetch-staff-rooms';
import type { StaffRoomsResult } from '@/features/staff-rooms/types/staff-rooms-result';
import { fetchStaffTests } from '@/features/staff-tests/services/fetch-staff-tests';
import type { StaffTestsResult } from '@/features/staff-tests/types/staff-tests-result';
import { getStaffHospitalsMessages } from '@/shared/i18n/get-staff-hospitals-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffHospitals } from '../services/fetch-staff-hospitals';
import type { StaffHospitalsResult } from '../types/staff-hospitals-result';
import { StaffHospitalList } from './StaffHospitalList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-hospitals', () => ({
  fetchStaffHospitals: vi.fn(),
}));

vi.mock('@/features/staff-departments/services/fetch-staff-departments', () => ({
  fetchStaffDepartments: vi.fn(),
}));

vi.mock('@/features/staff-rooms/services/fetch-staff-rooms', () => ({
  fetchStaffRooms: vi.fn(),
}));

vi.mock('@/features/staff-tests/services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

vi.mock('@/features/staff-checklist-items/services/fetch-staff-checklist-items', () => ({
  fetchStaffChecklistItems: vi.fn(),
}));

vi.mock('@/features/staff-notices/services/fetch-staff-notices', () => ({
  fetchStaffNotices: vi.fn(),
}));

vi.mock('@/features/staff-reports/services/fetch-staff-reports', () => ({
  fetchStaffReports: vi.fn(),
}));

vi.mock('@/features/staff-admin/services/fetch-hospital-admins', () => ({
  fetchHospitalAdmins: vi.fn(),
}));

vi.mock('@/features/staff-invites/services/fetch-staff-invites', () => ({
  fetchStaffInvites: vi.fn(),
}));

const fetchMock = vi.mocked(fetchStaffHospitals);
const departmentsMock = vi.mocked(fetchStaffDepartments);
const roomsMock = vi.mocked(fetchStaffRooms);
const testsMock = vi.mocked(fetchStaffTests);
const checklistItemsMock = vi.mocked(fetchStaffChecklistItems);
const noticesMock = vi.mocked(fetchStaffNotices);
const reportsMock = vi.mocked(fetchStaffReports);
const adminsMock = vi.mocked(fetchHospitalAdmins);
const invitesMock = vi.mocked(fetchStaffInvites);
const userId = 'a8000000-0000-4000-8000-000000000001';
const otherUserId = 'a8000000-0000-4000-8000-000000000002';

function resolved(id = userId): StaffHospitalsResult {
  return {
    status: 'resolved',
    data: {
      user_id: id,
      hospitals: [
        {
          hospital_id: 'a0000000-0000-4000-8000-000000000001',
          name_bn: 'ডেমো হাসপাতাল',
          name_en: 'Demo Hospital',
          is_demo: true,
          is_active: false,
        },
      ],
    },
  };
}

describe('StaffHospitalList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(resolved());
    departmentsMock.mockReset();
    departmentsMock.mockReturnValue(new Promise<StaffDepartmentsResult>(() => {}));
    roomsMock.mockReset();
    roomsMock.mockReturnValue(new Promise<StaffRoomsResult>(() => {}));
    testsMock.mockReset();
    testsMock.mockReturnValue(new Promise<StaffTestsResult>(() => {}));
    checklistItemsMock.mockReset();
    checklistItemsMock.mockReturnValue(new Promise<StaffChecklistItemsResult>(() => {}));
    noticesMock.mockReset();
    noticesMock.mockReturnValue(new Promise<StaffNoticesResult>(() => {}));
    reportsMock.mockReset();
    reportsMock.mockReturnValue(new Promise<StaffReportsResult>(() => {}));
    adminsMock.mockReset();
    adminsMock.mockReturnValue(new Promise<HospitalAdminsResult>(() => {}));
    invitesMock.mockReset();
    invitesMock.mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise<StaffHospitalsResult>(() => {}));

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    expect(screen.getByRole('status').textContent).toBe(getStaffHospitalsMessages('en').loading);
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('button')).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(userId, expect.any(AbortSignal));
  });

  it.each(['bn', 'en'] as const)('shows hospital names and status in %s', async (locale) => {
    preferences.locale = locale;
    const messages = getStaffHospitalsMessages(locale);

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    const name = locale === 'bn' ? 'ডেমো হাসপাতাল' : 'Demo Hospital';

    expect(await screen.findByRole('heading', { name, level: 3 })).toBeDefined();
    expect(screen.getByText(messages.inactive)).toBeDefined();
    expect(screen.getByText(messages.demo)).toBeDefined();
    expect(screen.getByText(messages.demoDescription)).toBeDefined();
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('false');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('shows active non-demo hospitals without a demo warning', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: {
        user_id: userId,
        hospitals: [
          {
            hospital_id: 'a0000000-0000-4000-8000-000000000001',
            name_bn: 'হাসপাতাল',
            name_en: 'Hospital',
            is_demo: false,
            is_active: true,
          },
        ],
      },
    });

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    expect(await screen.findByText(getStaffHospitalsMessages('en').active)).toBeDefined();
    expect(screen.queryByText(getStaffHospitalsMessages('en').demo)).toBeNull();
  });

  it('shows the empty state', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospitals: [] },
    });

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    expect(await screen.findByText(getStaffHospitalsMessages('en').empty)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('retries a failed request only after the user clicks reload', async () => {
    const user = userEvent.setup();
    const messages = getStaffHospitalsMessages('en');

    fetchMock.mockResolvedValueOnce({ status: 'unavailable' });

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    await screen.findByText(messages.unavailable);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(await screen.findByRole('heading', { name: 'Demo Hospital' })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'offers an account recheck for %s',
    async (status) => {
      const user = userEvent.setup();
      const onCheckState = vi.fn();
      const messages = getStaffHospitalsMessages('en');
      fetchMock.mockResolvedValue({ status });

      render(
        <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={onCheckState} />,
      );

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.queryByRole('list')).toBeNull();

      await user.click(screen.getByRole('button', { name: messages.checkAccess }));

      expect(onCheckState).toHaveBeenCalledOnce();
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  it('handles an unexpected rejection', async () => {
    fetchMock.mockRejectedValue(new Error('Network failure'));

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    expect(await screen.findByText(getStaffHospitalsMessages('en').unavailable)).toBeDefined();
  });

  it('switches language without requesting hospitals again', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={onCheckState} />,
    );

    await screen.findByRole('heading', { name: 'Demo Hospital' });

    preferences.locale = 'bn';
    rerender(
      <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={onCheckState} />,
    );

    expect(screen.getByRole('heading', { name: 'ডেমো হাসপাতাল' })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffHospitalsResult) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<StaffHospitalsResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(
      <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />,
    );

    const signal = fetchMock.mock.calls[0]?.[1];
    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      complete?.(resolved());
    });

    expect(screen.queryByRole('region')).toBeNull();
  });

  it('ignores a previous account response after switching accounts', async () => {
    let completeOld: ((result: StaffHospitalsResult) => void) | undefined;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffHospitalsResult>((resolve) => {
            completeOld = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: otherUserId, hospitals: [] },
      });

    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={onCheckState} />,
    );

    const oldSignal = fetchMock.mock.calls[0]?.[1];

    rerender(
      <StaffHospitalList
        canEditHospitals={false}
        userId={otherUserId}
        onCheckState={onCheckState}
      />,
    );

    expect(oldSignal?.aborted).toBe(true);
    await screen.findByText(getStaffHospitalsMessages('en').empty);

    await act(async () => {
      completeOld?.(resolved());
    });

    expect(screen.queryByRole('heading', { name: 'Demo Hospital' })).toBeNull();
    expect(fetchMock).toHaveBeenLastCalledWith(otherUserId, expect.any(AbortSignal));
  });

  it('immediately removes loaded hospital data when the account changes', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={onCheckState} />,
    );

    await screen.findByRole('heading', { name: 'Demo Hospital' });

    fetchMock.mockReturnValue(new Promise<StaffHospitalsResult>(() => {}));

    rerender(
      <StaffHospitalList
        canEditHospitals={false}
        userId={otherUserId}
        onCheckState={onCheckState}
      />,
    );

    expect(screen.queryByRole('heading', { name: 'Demo Hospital' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(getStaffHospitalsMessages('en').loading);
  });
  it('loads every management section only after selection and cancels when closed', async () => {
    const user = userEvent.setup();

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    const button = await screen.findByRole('button', {
      name: 'Manage hospital information: Demo Hospital',
    });

    expect(departmentsMock).not.toHaveBeenCalled();
    expect(roomsMock).not.toHaveBeenCalled();
    expect(testsMock).not.toHaveBeenCalled();
    expect(checklistItemsMock).not.toHaveBeenCalled();
    expect(noticesMock).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    await user.click(button);

    expect(departmentsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
      expect.any(AbortSignal),
    );
    expect(roomsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
      expect.any(AbortSignal),
    );
    expect(testsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
      expect.any(AbortSignal),
    );
    expect(checklistItemsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
      expect.any(AbortSignal),
    );
    expect(noticesMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
      expect.any(AbortSignal),
    );
    expect(reportsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000001', status: 'new', before: null },
      expect.any(AbortSignal),
    );
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Departments' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Departments' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Rooms' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Rooms' }));

    expect(screen.getByRole('heading', { name: 'Rooms' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Departments' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Tests' }));

    expect(screen.getByRole('heading', { name: 'Tests' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Rooms' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Items to bring' }));

    expect(screen.getByRole('heading', { name: 'Items to bring' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Tests' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Notices' }));

    expect(screen.getByRole('heading', { name: 'Notices' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Items to bring' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Reports' }));

    expect(screen.getByRole('heading', { name: 'Patient reports' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Notices' })).toBeNull();
    expect(departmentsMock).toHaveBeenCalledTimes(1);
    expect(roomsMock).toHaveBeenCalledTimes(1);
    expect(testsMock).toHaveBeenCalledTimes(1);
    expect(checklistItemsMock).toHaveBeenCalledTimes(1);
    expect(noticesMock).toHaveBeenCalledTimes(1);
    expect(reportsMock).toHaveBeenCalledTimes(1);

    const signal = departmentsMock.mock.calls[0]?.[2];
    const roomsSignal = roomsMock.mock.calls[0]?.[2];
    const testsSignal = testsMock.mock.calls[0]?.[2];
    const checklistItemsSignal = checklistItemsMock.mock.calls[0]?.[2];
    const noticesSignal = noticesMock.mock.calls[0]?.[2];
    const reportsSignal = reportsMock.mock.calls[0]?.[2];

    await user.click(button);

    expect(signal?.aborted).toBe(true);
    expect(roomsSignal?.aborted).toBe(true);
    expect(testsSignal?.aborted).toBe(true);
    expect(checklistItemsSignal?.aborted).toBe(true);
    expect(noticesSignal?.aborted).toBe(true);
    expect(reportsSignal?.aborted).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('heading', { name: 'Departments' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Rooms' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Tests' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Items to bring' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Notices' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Patient reports' })).toBeNull();
  });

  it('switches the selected hospital and cancels the previous hospital requests', async () => {
    const user = userEvent.setup();

    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: {
        user_id: userId,
        hospitals: [
          {
            hospital_id: 'a0000000-0000-4000-8000-000000000001',
            name_bn: 'হাসপাতাল ক',
            name_en: 'Hospital A',
            is_demo: true,
            is_active: true,
          },
          {
            hospital_id: 'a0000000-0000-4000-8000-000000000002',
            name_bn: 'হাসপাতাল খ',
            name_en: 'Hospital B',
            is_demo: true,
            is_active: true,
          },
        ],
      },
    });

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    await user.click(
      await screen.findByRole('button', { name: 'Manage hospital information: Hospital A' }),
    );

    const oldSignal = departmentsMock.mock.calls[0]?.[2];
    const oldRoomsSignal = roomsMock.mock.calls[0]?.[2];
    const oldTestsSignal = testsMock.mock.calls[0]?.[2];
    const oldReportsSignal = reportsMock.mock.calls[0]?.[2];

    await user.click(
      screen.getByRole('button', { name: 'Manage hospital information: Hospital B' }),
    );

    expect(oldSignal?.aborted).toBe(true);
    expect(departmentsMock).toHaveBeenLastCalledWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000002' },
      expect.any(AbortSignal),
    );
    expect(oldRoomsSignal?.aborted).toBe(true);
    expect(roomsMock).toHaveBeenLastCalledWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000002' },
      expect.any(AbortSignal),
    );
    expect(oldTestsSignal?.aborted).toBe(true);
    expect(testsMock).toHaveBeenLastCalledWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000002' },
      expect.any(AbortSignal),
    );
    expect(oldReportsSignal?.aborted).toBe(true);
    expect(reportsMock).toHaveBeenLastCalledWith(
      userId,
      { hospitalId: 'a0000000-0000-4000-8000-000000000002', status: 'new', before: null },
      expect.any(AbortSignal),
    );
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { name: 'Departments' })).toHaveLength(1);
    expect(
      screen
        .getByRole('button', { name: 'Manage hospital information: Hospital A' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('clears department selection and cancels its request when the account changes', async () => {
    const user = userEvent.setup();
    const onCheckState = vi.fn();

    const { rerender } = render(
      <StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={onCheckState} />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Manage hospital information: Demo Hospital' }),
    );

    const signal = departmentsMock.mock.calls[0]?.[2];
    fetchMock.mockResolvedValue(resolved(otherUserId));

    rerender(
      <StaffHospitalList
        canEditHospitals={false}
        userId={otherUserId}
        onCheckState={onCheckState}
      />,
    );

    const button = await screen.findByRole('button', {
      name: 'Manage hospital information: Demo Hospital',
    });

    expect(signal?.aborted).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('heading', { name: 'Departments' })).toBeNull();
    expect(departmentsMock).toHaveBeenCalledTimes(1);
  });

  it('opens each hospital on the departments tab', async () => {
    const user = userEvent.setup();

    render(<StaffHospitalList canEditHospitals={false} userId={userId} onCheckState={vi.fn()} />);

    const button = await screen.findByRole('button', {
      name: 'Manage hospital information: Demo Hospital',
    });

    await user.click(button);
    await user.click(screen.getByRole('tab', { name: 'Rooms' }));
    await user.click(button);
    await user.click(button);

    expect(screen.getByRole('tab', { name: 'Departments' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Departments' })).toBeDefined();
  });

  it.each([
    [false, ['Departments', 'Rooms', 'Tests', 'Items to bring', 'Notices', 'Reports']],
    [true, ['Departments', 'Rooms', 'Tests', 'Items to bring', 'Notices', 'Reports', 'Admins']],
  ])(
    'shows reports to all staff and admins only to super admins: %s',
    async (canEditHospitals, tabs) => {
      const user = userEvent.setup();

      render(
        <StaffHospitalList
          canEditHospitals={canEditHospitals}
          userId={userId}
          onCheckState={vi.fn()}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: 'Manage hospital information: Demo Hospital' }),
      );

      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(tabs);

      if (canEditHospitals) {
        expect(adminsMock).toHaveBeenCalledExactlyOnceWith(
          userId,
          { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
          expect.any(AbortSignal),
        );

        await user.click(screen.getByRole('tab', { name: 'Admins' }));

        expect(screen.getByRole('heading', { name: 'Hospital admins' })).toBeDefined();
        expect(screen.getByRole('heading', { name: 'Invite a new staff member' })).toBeDefined();
        expect(invitesMock).toHaveBeenCalledExactlyOnceWith(
          { hospitalId: 'a0000000-0000-4000-8000-000000000001' },
          expect.any(AbortSignal),
        );
      } else {
        expect(adminsMock).not.toHaveBeenCalled();
        expect(invitesMock).not.toHaveBeenCalled();
      }
    },
  );
});
