// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendStaffDeletion } from '@/features/staff-deletion/services/send-staff-deletion';
import { fetchStaffDepartments } from '@/features/staff-departments/services/fetch-staff-departments';
import type { StaffDepartmentsResult } from '@/features/staff-departments/types/staff-departments-result';
import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import { getStaffRoomEditorMessages } from '@/shared/i18n/get-staff-room-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffRooms } from '../services/fetch-staff-rooms';
import { sendStaffRoomChange } from '../services/send-staff-room-change';
import type { StaffRoom } from '../types/staff-room';
import type { StaffRoomSaveResult } from '../types/staff-room-save-result';
import { StaffRoomEditor } from './StaffRoomEditor';
import { StaffRoomList } from './StaffRoomList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('@/features/staff-deletion/services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

vi.mock('../services/send-staff-room-change', () => ({
  sendStaffRoomChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-rooms', () => ({
  fetchStaffRooms: vi.fn(),
}));

vi.mock('@/features/staff-departments/services/fetch-staff-departments', () => ({
  fetchStaffDepartments: vi.fn(),
}));

const saveMock = vi.mocked(sendStaffRoomChange);
const roomsMock = vi.mocked(fetchStaffRooms);
const departmentsMock = vi.mocked(fetchStaffDepartments);

const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const pathologyId = '20000000-0000-4000-8000-000000000001';
const radiologyId = '20000000-0000-4000-8000-000000000002';

const room: StaffRoom = {
  room_id: '30000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: pathologyId,
  slug: 'sample-room',
  name_bn: 'নমুনা সংগ্রহ কক্ষ',
  name_en: 'Sample Room',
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
  is_active: true,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  revision: 3,
};

function departments(): StaffDepartmentsResult {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      departments: [
        {
          department_id: pathologyId,
          hospital_id: hospitalId,
          slug: 'pathology',
          name_bn: 'প্যাথলজি',
          name_en: 'Pathology',
          is_active: true,
          revision: 1,
        },
        {
          department_id: radiologyId,
          hospital_id: hospitalId,
          slug: 'radiology',
          name_bn: 'রেডিওলজি',
          name_en: 'Radiology',
          is_active: false,
          revision: 2,
        },
      ],
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function setup(initial: StaffRoom | null = room) {
  const props = {
    userId,
    hospitalId,
    canDelete: false,
    room: initial,
    onCancel: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return {
    ...render(<StaffRoomEditor {...props} />),
    props,
  };
}

async function ready() {
  const messages = getStaffRoomEditorMessages(preferences.locale);

  await waitFor(() => {
    expect(screen.getByRole('button', { name: messages.review }).hasAttribute('disabled')).toBe(
      false,
    );
  });
}

function textbox(name: string) {
  return screen.getByRole('textbox', { name });
}

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, value: string) {
  await user.click(textbox(name));
  await user.paste(value);
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  const messages = getStaffRoomEditorMessages(preferences.locale);

  await user.click(screen.getByRole('button', { name: messages.review }));
  await user.click(screen.getByRole('button', { name: messages.confirm }));
}

const unchangedChange = {
  hospitalId,
  roomId: room.room_id,
  departmentId: pathologyId,
  slug: room.slug,
  nameBn: room.name_bn,
  nameEn: room.name_en,
  buildingNameBn: room.building_name_bn,
  buildingNameEn: room.building_name_en,
  floorNumber: 0,
  floorLabelBn: room.floor_label_bn,
  floorLabelEn: room.floor_label_en,
  roomNumber: room.room_number,
  landmarkBn: null,
  landmarkEn: null,
  directionsBn: null,
  directionsEn: null,
  isActive: true,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  expectedRevision: 3,
};

describe('StaffRoomEditor', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    preferences.locale = 'en';
    saveMock.mockReset();
    roomsMock.mockReset();
    departmentsMock.mockReset();

    departmentsMock.mockResolvedValue(departments());
    saveMock.mockResolvedValue({ status: 'saved', data: room });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each(['bn', 'en'] as const)(
    'requires confirmation before saving an existing room in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffRoomEditorMessages(locale);
      const user = userEvent.setup();
      const { props } = setup();

      expect(screen.getByRole('heading', { name: messages.edit })).toBeDefined();

      await ready();
      await user.click(screen.getByRole('button', { name: messages.review }));

      expect(saveMock).not.toHaveBeenCalled();
      expect(screen.getByText(messages.reviewTitle)).toBeDefined();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));

      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages.saved)).toBeDefined();
      expect(saveMock).toHaveBeenCalledExactlyOnceWith(unchangedChange);
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(room.room_id);
    },
  );

  it('loads the hospital departments and marks inactive ones', async () => {
    const messages = getStaffRoomEditorMessages('en');
    setup();

    await ready();

    expect(departmentsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId },
      expect.any(AbortSignal),
    );

    const select = screen.getByRole('combobox', { name: messages.department });

    expect(select).toHaveProperty('value', pathologyId);
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([messages.noDepartment, 'Pathology', `Radiology ${messages.inactiveDepartment}`]);
  });

  it('creates a room with a department, guidance and an inactive status', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    const { props } = setup(null);
    await ready();

    await fill(user, messages.slug, 'x-ray');
    await fill(user, messages.nameBn, 'এক্স-রে কক্ষ');
    await fill(user, messages.nameEn, '  X-ray Room  ');
    await user.selectOptions(
      screen.getByRole('combobox', { name: messages.department }),
      radiologyId,
    );
    await fill(user, messages.buildingNameBn, 'নতুন ভবন');
    await fill(user, messages.buildingNameEn, 'New Building');
    await fill(user, messages.floorNumber, '২');
    await fill(user, messages.floorLabelBn, 'দ্বিতীয় তলা');
    await fill(user, messages.floorLabelEn, 'Second Floor');
    await fill(user, messages.roomNumber, '205');
    await fill(user, messages.landmarkBn, 'লিফটের পাশে');
    await fill(user, messages.landmarkEn, 'Next to the lift');
    await fill(user, messages.directionsBn, 'সিঁড়ি দিয়ে উঠে ডানে');
    await fill(user, messages.directionsEn, 'Take the stairs and turn right');
    await user.click(screen.getByRole('checkbox', { name: messages.active }));

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText('Radiology', { selector: 'dd' })).toBeDefined();
    expect(screen.getByText(messages.inactiveValue, { selector: 'dd' })).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      roomId: null,
      departmentId: radiologyId,
      slug: 'x-ray',
      nameBn: 'এক্স-রে কক্ষ',
      nameEn: 'X-ray Room',
      buildingNameBn: 'নতুন ভবন',
      buildingNameEn: 'New Building',
      floorNumber: 2,
      floorLabelBn: 'দ্বিতীয় তলা',
      floorLabelEn: 'Second Floor',
      roomNumber: '205',
      landmarkBn: 'লিফটের পাশে',
      landmarkEn: 'Next to the lift',
      directionsBn: 'সিঁড়ি দিয়ে উঠে ডানে',
      directionsEn: 'Take the stairs and turn right',
      isActive: false,
      mapLatitude: null,
      mapLongitude: null,
      mapTargetType: null,
      mapVerifiedAt: null,
      expectedRevision: null,
    });

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(room.room_id);
  }, 15_000);

  it('rejects blank required fields and focuses the first invalid input', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    setup(null);
    await ready();

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();

    for (const label of [
      messages.slug,
      messages.nameBn,
      messages.nameEn,
      messages.buildingNameBn,
      messages.buildingNameEn,
      messages.floorNumber,
      messages.floorLabelBn,
      messages.floorLabelEn,
      messages.roomNumber,
    ]) {
      expect(textbox(label).getAttribute('aria-invalid')).toBe('true');
    }

    expect(textbox(messages.landmarkBn).getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(textbox(messages.slug));
  });

  it('requires both translations of a landmark', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    setup();
    await ready();

    await fill(user, messages.landmarkBn, 'লিফটের পাশে');
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(textbox(messages.landmarkEn).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(textbox(messages.landmarkEn));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('requires on-site confirmation before saving a new map location', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T03:00:00.000Z'));
    setup();
    await ready();

    await fill(user, messages.mapLatitude, '23.725123');
    await fill(user, messages.mapLongitude, '90.398456');
    await user.selectOptions(
      screen.getByRole('combobox', { name: messages.mapTargetType }),
      'entrance',
    );
    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirmation = screen.getByRole('checkbox', { name: messages.mapConfirm });

    expect(screen.getByText(messages.mapConfirmError)).toBeDefined();
    expect(confirmation.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(confirmation);
    expect(saveMock).not.toHaveBeenCalled();

    await user.click(confirmation);
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.mapVerifiedNow, { selector: 'dd' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      ...unchangedChange,
      mapLatitude: 23.725123,
      mapLongitude: 90.398456,
      mapTargetType: 'entrance',
      mapVerifiedAt: '2026-11-18T03:00:00.000Z',
    });
  });

  it('keeps the original verification date for an unchanged map location', async () => {
    const user = userEvent.setup();
    const mappedRoom: StaffRoom = {
      ...room,
      map_latitude: 23.725123,
      map_longitude: 90.398456,
      map_target_type: 'building',
      map_verified_at: '2026-01-01T00:00:00.123456+00:00',
    };
    setup(mappedRoom);
    await ready();

    await confirmSave(user);

    expect(saveMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        mapLatitude: 23.725123,
        mapLongitude: 90.398456,
        mapTargetType: 'building',
        mapVerifiedAt: '2026-01-01T00:00:00.123456+00:00',
      }),
    );
  });

  it('blocks saving until departments load and offers a retry after a failure', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');

    departmentsMock.mockResolvedValueOnce({ status: 'unavailable' });
    setup();

    expect(await screen.findByText(messages.departmentsUnavailable)).toBeDefined();
    expect(screen.getByRole('button', { name: messages.review }).hasAttribute('disabled')).toBe(
      true,
    );

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.retryDepartments }));
    await ready();

    expect(screen.queryByText(messages.departmentsUnavailable)).toBeNull();
    expect(departmentsMock).toHaveBeenCalledTimes(2);
  });

  it('cancels the department request when closed', () => {
    departmentsMock.mockReturnValue(new Promise<StaffDepartmentsResult>(() => {}));
    const { unmount } = setup();

    const signal = departmentsMock.mock.calls[0]?.[2];
    unmount();

    expect(signal?.aborted).toBe(true);
  });

  it('allows returning from review without losing changes or sending a request', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    setup();
    await ready();

    await user.clear(textbox(messages.nameEn));
    await fill(user, messages.nameEn, 'Updated Room');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(screen.getByDisplayValue('Updated Room')).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    const pending = deferred<StaffRoomSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirmButton = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(confirmButton.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve({ status: 'saved', data: room });
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('false');
  });

  it.each(['invalid', 'slug-conflict', 'unavailable'] as const)(
    'preserves entered values after %s without automatically retrying',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffRoomEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await user.clear(textbox(messages.nameEn));
      await fill(user, messages.nameEn, 'Edited Room');
      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.getByDisplayValue('Edited Room')).toBeDefined();
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    'conflict',
    'outcome-unknown',
    'room-not-found',
    'department-not-found',
    'revision-limit',
  ] as const)('requires reloading after %s before another save', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages[status])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
    expect(screen.queryByRole('button', { name: messages.cancel })).toBeNull();

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(room.room_id);
    expect(props.onCheckState).not.toHaveBeenCalled();
  });

  it.each([
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('requires an account check after %s', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages[status])).toBeDefined();

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('does not submit a room belonging to another hospital', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    setup({ ...room, hospital_id: otherHospitalId });
    await ready();

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages['hospital-not-found'])).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('treats an unexpected request rejection as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected request failure'));
    setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
  });

  it('ignores a save response after unmounting', async () => {
    const user = userEvent.setup();
    const pending = deferred<StaffRoomSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount, props } = setup();
    await ready();

    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve({ status: 'saved', data: room });
    });

    expect(screen.queryByRole('form')).toBeNull();
    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('preserves unsaved values when the language changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    const { rerender, props } = setup();
    await ready();

    await user.clear(textbox(messages.nameEn));
    await fill(user, messages.nameEn, 'Unsaved Room');

    preferences.locale = 'bn';
    rerender(<StaffRoomEditor {...props} />);

    expect(
      screen.getByRole('heading', { name: getStaffRoomEditorMessages('bn').edit }),
    ).toBeDefined();
    expect(screen.getByDisplayValue('Unsaved Room')).toBeDefined();
    expect(departmentsMock).toHaveBeenCalledTimes(1);
  });

  it('shows the saved room after loading the current list', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    const listed: StaffRoom[] = ['First', 'Second', 'Third'].map((name, index) => ({
      ...room,
      room_id: `b2000000-0000-4000-8000-00000000000${index}`,
      slug: `room-${index}`,
      name_en: `${name} room`,
    }));
    const [first, target, third] = listed as [StaffRoom, StaffRoom, StaffRoom];
    const saved = { ...target, is_active: false, revision: target.revision + 1 };

    roomsMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, rooms: listed },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          rooms: [first, saved, third],
        },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: saved });

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${target.name_en}` }),
    );
    await ready();
    await user.click(screen.getByRole('checkbox', { name: messages.active }));
    await confirmSave(user);
    await screen.findByText(messages.saved);

    expect(scrollIntoView).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.reload }));

    const editButton = await screen.findByRole('button', {
      name: `${messages.edit}: ${target.name_en}`,
    });

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(editButton.closest('li'));
    expect(document.activeElement).toBe(editButton);
  });

  it('opens from the room list and uses the freshly loaded revision after a save', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    const updatedRoom: StaffRoom = { ...room, name_en: 'Updated Room', revision: 4 };

    roomsMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, rooms: [room] },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, rooms: [updatedRoom] },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: updatedRoom });

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${room.name_en}` }),
    );
    await ready();

    expect(screen.queryByRole('button', { name: messages.create })).toBeNull();

    await user.clear(textbox(messages.nameEn));
    await fill(user, messages.nameEn, updatedRoom.name_en);
    await confirmSave(user);

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ roomId: room.room_id, expectedRevision: 3 }),
    );

    await user.click(screen.getByRole('button', { name: messages.reload }));
    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${updatedRoom.name_en}` }),
    );
    await ready();
    await confirmSave(user);

    expect(saveMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ roomId: room.room_id, expectedRevision: 4 }),
    );
    expect(roomsMock).toHaveBeenCalledTimes(2);
  });

  it('opens an empty editor from the room list and returns to the list on cancel', async () => {
    const user = userEvent.setup();
    const messages = getStaffRoomEditorMessages('en');
    roomsMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, rooms: [room] },
    });

    render(
      <StaffRoomList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(await screen.findByRole('button', { name: messages.create }));

    expect(screen.getByRole('heading', { name: messages.create })).toBeDefined();
    expect(textbox(messages.slug)).toHaveProperty('value', '');
    expect(screen.queryByText(room.name_en)).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(screen.getByText(room.name_en)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('offers deletion only to a super admin editing a saved room', async () => {
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffRoomEditorMessages(preferences.locale).review;
    const saved = setup();

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();

    saved.rerender(<StaffRoomEditor {...saved.props} canDelete />);
    expect(await screen.findByRole('button', { name: deletion.delete })).toBeTruthy();

    cleanup();
    const created = setup(null);
    created.rerender(<StaffRoomEditor {...created.props} canDelete />);

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();
  });

  it('locks the form while deleting the room and reloads the list afterwards', async () => {
    vi.mocked(sendStaffDeletion).mockResolvedValue({ status: 'deleted' });
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffRoomEditorMessages(preferences.locale).review;
    const user = userEvent.setup();
    const { container, rerender, props } = setup();

    rerender(<StaffRoomEditor {...props} canDelete />);
    await user.click(await screen.findByRole('button', { name: deletion.delete }));

    const fields = container.querySelector('fieldset');
    expect(fields?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: review })).toBeNull();

    await user.click(screen.getByRole('button', { name: deletion.cancel }));
    expect(fields?.disabled).toBe(false);
    expect(screen.getByRole('button', { name: review })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: deletion.delete }));
    await user.click(screen.getByRole('button', { name: deletion.confirm }));

    expect(vi.mocked(sendStaffDeletion)).toHaveBeenCalledExactlyOnceWith('room', {
      hospitalId: hospitalId,
      recordId: room.room_id,
      expectedRevision: room.revision,
    });
    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([true, false])(
    'passes the delete permission %s from the room list to its editor',
    async (canDelete) => {
      const user = userEvent.setup();
      const messages = getStaffRoomEditorMessages('en');
      const deletion = getStaffDeletionMessages('en');

      roomsMock.mockResolvedValue({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, rooms: [room] },
      });

      render(
        <StaffRoomList
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: `${messages.edit}: ${room.name_en}` }),
      );
      await screen.findByRole('button', { name: messages.review });

      expect(screen.queryByRole('button', { name: deletion.delete }) !== null).toBe(canDelete);
    },
  );
});
