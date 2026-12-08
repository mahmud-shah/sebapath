// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Locale } from '@/shared/i18n/types';

import { fetchStaffHospitals } from '../services/fetch-staff-hospitals';
import { StaffHospitalList } from './StaffHospitalList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

const received = vi.hoisted(() => new Map<string, boolean>());

function stub(name: string) {
  return function Stub({ canDelete }: Readonly<{ canDelete: boolean }>) {
    received.set(name, canDelete);
    return <p>{name}</p>;
  };
}

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-hospitals', () => ({
  fetchStaffHospitals: vi.fn(),
}));

vi.mock('./StaffHospitalEditor', () => ({ StaffHospitalEditor: stub('hospital') }));
vi.mock('@/features/staff-departments/components/StaffDepartmentList', () => ({
  StaffDepartmentList: stub('departments'),
}));
vi.mock('@/features/staff-rooms/components/StaffRoomList', () => ({
  StaffRoomList: stub('rooms'),
}));
vi.mock('@/features/staff-tests/components/StaffTestList', () => ({
  StaffTestList: stub('tests'),
}));
vi.mock('@/features/staff-checklist-items/components/StaffChecklistItemList', () => ({
  StaffChecklistItemList: stub('items'),
}));
vi.mock('@/features/staff-notices/components/StaffNoticeList', () => ({
  StaffNoticeList: stub('notices'),
}));
vi.mock('@/features/staff-reports/components/StaffReportList', () => ({
  StaffReportList: () => <p>reports</p>,
}));

const fetchMock = vi.mocked(fetchStaffHospitals);
const userId = 'a8000000-0000-4000-8000-000000000001';

describe('StaffHospitalList delete permission', () => {
  beforeEach(() => {
    received.clear();
    fetchMock.mockReset();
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
  });

  afterEach(() => {
    cleanup();
  });

  it.each([true, false])('passes %s to every section list', async (canEditHospitals) => {
    const user = userEvent.setup();

    render(
      <StaffHospitalList
        canEditHospitals={canEditHospitals}
        userId={userId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Manage hospital information: Hospital' }),
    );

    for (const tab of ['Rooms', 'Tests', 'Items to bring', 'Notices']) {
      await user.click(screen.getByRole('tab', { name: tab }));
    }

    expect(Object.fromEntries(received)).toEqual({
      departments: canEditHospitals,
      rooms: canEditHospitals,
      tests: canEditHospitals,
      items: canEditHospitals,
      notices: canEditHospitals,
    });
  });

  it('lets a super admin delete from the hospital editor', async () => {
    const user = userEvent.setup();

    render(<StaffHospitalList canEditHospitals userId={userId} onCheckState={vi.fn()} />);

    await user.click(
      await screen.findByRole('button', { name: 'Edit hospital details: Hospital' }),
    );

    expect(received.get('hospital')).toBe(true);
  });
});
