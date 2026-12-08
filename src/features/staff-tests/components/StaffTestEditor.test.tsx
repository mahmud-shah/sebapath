// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendStaffDeletion } from '@/features/staff-deletion/services/send-staff-deletion';
import { fetchStaffDepartments } from '@/features/staff-departments/services/fetch-staff-departments';
import type { StaffDepartmentsResult } from '@/features/staff-departments/types/staff-departments-result';
import { fetchStaffRooms } from '@/features/staff-rooms/services/fetch-staff-rooms';
import type { StaffRoom } from '@/features/staff-rooms/types/staff-room';
import type { StaffRoomsResult } from '@/features/staff-rooms/types/staff-rooms-result';
import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import { getStaffTestEditorMessages } from '@/shared/i18n/get-staff-test-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffTests } from '../services/fetch-staff-tests';
import { sendStaffTestChange } from '../services/send-staff-test-change';
import type { StaffTest, StaffTestChange } from '../types/staff-test';
import type { StaffTestSaveResult } from '../types/staff-test-save-result';
import { StaffTestEditor } from './StaffTestEditor';
import { StaffTestList } from './StaffTestList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('@/features/staff-deletion/services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

vi.mock('../services/send-staff-test-change', () => ({
  sendStaffTestChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

vi.mock('@/features/staff-departments/services/fetch-staff-departments', () => ({
  fetchStaffDepartments: vi.fn(),
}));

vi.mock('@/features/staff-rooms/services/fetch-staff-rooms', () => ({
  fetchStaffRooms: vi.fn(),
}));

const saveMock = vi.mocked(sendStaffTestChange);
const testsMock = vi.mocked(fetchStaffTests);
const departmentsMock = vi.mocked(fetchStaffDepartments);
const roomsMock = vi.mocked(fetchStaffRooms);

const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const pathologyId = '20000000-0000-4000-8000-000000000001';
const radiologyId = '20000000-0000-4000-8000-000000000002';
const sampleRoomId = '30000000-0000-4000-8000-000000000001';
const counterId = '30000000-0000-4000-8000-000000000002';
const verifiedAt = '2026-01-01T00:00:00.123456+00:00';

const test: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: pathologyId,
  room_id: sampleRoomId,
  payment_room_id: null,
  slug: 'blood-test',
  name_bn: 'রক্ত পরীক্ষা',
  name_en: 'Blood Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: true,
  token_required: null,
  appointment_required: null,
  cost_type: 'paid',
  cost_amount: 150,
  price_source: 'Fee list 2026',
  price_verified_at: verifiedAt,
  is_active: true,
  revision: 3,
};

const unchangedChange: StaffTestChange = {
  hospitalId,
  testId: test.test_id,
  departmentId: pathologyId,
  roomId: sampleRoomId,
  paymentRoomId: null,
  slug: test.slug,
  nameBn: test.name_bn,
  nameEn: test.name_en,
  explanationBn: test.explanation_bn,
  explanationEn: test.explanation_en,
  operatingHoursBn: null,
  operatingHoursEn: null,
  sampleCollectionHoursBn: null,
  sampleCollectionHoursEn: null,
  reportDeliveryBn: null,
  reportDeliveryEn: null,
  fastingRequired: true,
  tokenRequired: null,
  appointmentRequired: null,
  costType: 'paid',
  costAmount: 150,
  priceSource: 'Fee list 2026',
  priceVerified: false,
  isActive: true,
  expectedRevision: 3,
};

function room(id: string, nameEn: string, number: string, isActive = true): StaffRoom {
  return {
    room_id: id,
    hospital_id: hospitalId,
    department_id: null,
    slug: nameEn.toLowerCase().replace(/ /g, '-'),
    name_bn: nameEn === 'Sample Room' ? 'নমুনা কক্ষ' : 'কাউন্টার',
    name_en: nameEn,
    building_name_bn: 'প্রধান ভবন',
    building_name_en: 'Main Building',
    floor_number: 0,
    floor_label_bn: 'নিচতলা',
    floor_label_en: 'Ground Floor',
    room_number: number,
    landmark_bn: null,
    landmark_en: null,
    directions_bn: null,
    directions_en: null,
    is_active: isActive,
    map_latitude: null,
    map_longitude: null,
    map_target_type: null,
    map_verified_at: null,
    revision: 1,
  };
}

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

function rooms(): StaffRoomsResult {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      rooms: [
        room(sampleRoomId, 'Sample Room', '101'),
        room(counterId, 'Payment Counter', 'C-2', false),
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

function setup(initial: StaffTest | null = test) {
  const props = {
    userId,
    hospitalId,
    canDelete: false,
    test: initial,
    onCancel: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return {
    ...render(<StaffTestEditor {...props} />),
    props,
  };
}

function messagesNow() {
  return getStaffTestEditorMessages(preferences.locale);
}

async function ready() {
  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: messagesNow().review }).hasAttribute('disabled'),
    ).toBe(false);
  });
}

function textbox(name: string) {
  return screen.getByRole('textbox', { name });
}

function combobox(name: string) {
  return screen.getByRole('combobox', { name });
}

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, value: string) {
  await user.click(textbox(name));
  await user.paste(value);
}

async function replace(user: ReturnType<typeof userEvent.setup>, name: string, value: string) {
  await user.clear(textbox(name));
  await fill(user, name, value);
}

async function openReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: messagesNow().review }));
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  await openReview(user);
  await user.click(screen.getByRole('button', { name: messagesNow().confirm }));
}

function summary(label: string) {
  const term = screen.getAllByText(label, { selector: 'dt' })[0];
  return term?.nextElementSibling?.textContent;
}

describe('StaffTestEditor', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    preferences.locale = 'en';
    saveMock.mockReset();
    testsMock.mockReset();
    departmentsMock.mockReset();
    roomsMock.mockReset();

    departmentsMock.mockResolvedValue(departments());
    roomsMock.mockResolvedValue(rooms());
    saveMock.mockResolvedValue({ status: 'saved', data: test });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)(
    'requires confirmation before saving an existing test in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffTestEditorMessages(locale);
      const user = userEvent.setup();
      const { props } = setup();

      expect(screen.getByRole('heading', { name: messages.edit })).toBeDefined();

      await ready();
      await openReview(user);

      expect(saveMock).not.toHaveBeenCalled();
      expect(screen.getByText(messages.reviewTitle)).toBeDefined();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));

      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages.saved)).toBeDefined();
      expect(saveMock).toHaveBeenCalledExactlyOnceWith(unchangedChange);
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(test.test_id);
    },
  );

  it('loads departments and rooms and marks inactive ones', async () => {
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    expect(departmentsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId },
      expect.any(AbortSignal),
    );
    expect(roomsMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId },
      expect.any(AbortSignal),
    );

    const department = combobox(messages.department);
    const testRoom = combobox(messages.room);

    expect(department).toHaveProperty('value', pathologyId);
    expect(
      within(department)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([messages.chooseDepartment, 'Pathology', `Radiology ${messages.inactiveOption}`]);
    expect(testRoom).toHaveProperty('value', sampleRoomId);
    expect(combobox(messages.paymentRoom)).toHaveProperty('value', '');
    expect(
      within(testRoom)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      messages.noRoom,
      'Sample Room, 101',
      `Payment Counter, C-2 ${messages.inactiveOption}`,
    ]);
  });

  it('creates a complete test with a verified price', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    const { props } = setup(null);
    await ready();

    await fill(user, messages.slug, 'x-ray');
    await fill(user, messages.nameBn, 'এক্স-রে');
    await fill(user, messages.nameEn, '  X-ray  ');
    await user.selectOptions(combobox(messages.department), radiologyId);
    await fill(user, messages.explanationBn, 'বুকের ছবি তোলা হয়।');
    await fill(user, messages.explanationEn, 'An image of the chest is taken.');
    await user.selectOptions(combobox(messages.room), sampleRoomId);
    await user.selectOptions(combobox(messages.paymentRoom), counterId);
    await fill(user, messages.operatingHoursBn, 'সকাল ৮টা–দুপুর ২টা');
    await fill(user, messages.operatingHoursEn, '8 am–2 pm');
    await fill(user, messages.reportDeliveryBn, 'একই দিন');
    await fill(user, messages.reportDeliveryEn, 'Same day');
    await user.selectOptions(combobox(messages.fastingRequired), 'no');
    await user.selectOptions(combobox(messages.tokenRequired), 'yes');
    await user.selectOptions(combobox(messages.costType), 'subsidized');
    await fill(user, messages.costAmount, '১৫০.৫০');
    await fill(user, messages.priceSource, 'Fee list 2026');
    await user.click(screen.getByRole('checkbox', { name: messages.priceConfirm }));
    await user.click(screen.getByRole('checkbox', { name: messages.active }));

    await openReview(user);

    expect(summary(messages.department)).toBe('Radiology');
    expect(summary(messages.room)).toBe('Sample Room, 101');
    expect(summary(messages.paymentRoom)).toBe('Payment Counter, C-2');
    expect(summary(messages.sampleCollectionHoursEn)).toBe(messages.notProvided);
    expect(summary(messages.fastingRequired)).toBe(messages.no);
    expect(summary(messages.appointmentRequired)).toBe(messages.unknown);
    expect(summary(messages.price)?.replace(/\s/g, ' ')).toBe(
      `${messages.subsidized}, ${new Intl.NumberFormat('en', {
        style: 'currency',
        currency: 'BDT',
        maximumFractionDigits: 2,
      })
        .format(150.5)
        .replace(/\s/g, ' ')}`,
    );
    expect(summary(messages.priceVerification)).toBe(messages.verifiedNow);
    expect(summary(messages.active)).toBe(messages.inactiveValue);
    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      testId: null,
      departmentId: radiologyId,
      roomId: sampleRoomId,
      paymentRoomId: counterId,
      slug: 'x-ray',
      nameBn: 'এক্স-রে',
      nameEn: 'X-ray',
      explanationBn: 'বুকের ছবি তোলা হয়।',
      explanationEn: 'An image of the chest is taken.',
      operatingHoursBn: 'সকাল ৮টা–দুপুর ২টা',
      operatingHoursEn: '8 am–2 pm',
      sampleCollectionHoursBn: null,
      sampleCollectionHoursEn: null,
      reportDeliveryBn: 'একই দিন',
      reportDeliveryEn: 'Same day',
      fastingRequired: false,
      tokenRequired: true,
      appointmentRequired: null,
      costType: 'subsidized',
      costAmount: 150.5,
      priceSource: 'Fee list 2026',
      priceVerified: true,
      isActive: false,
      expectedRevision: null,
    });

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(test.test_id);
  }, 15_000);

  it('rejects blank required fields and focuses the first invalid input', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup(null);
    await ready();

    await openReview(user);

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();

    for (const label of [
      messages.slug,
      messages.nameBn,
      messages.nameEn,
      messages.explanationBn,
      messages.explanationEn,
    ]) {
      expect(textbox(label).getAttribute('aria-invalid')).toBe('true');
    }

    expect(combobox(messages.department).getAttribute('aria-invalid')).toBe('true');
    expect(textbox(messages.operatingHoursBn).getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(textbox(messages.slug));
  });

  it('requires both translations of a timing', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    await fill(user, messages.sampleCollectionHoursEn, '8–11 am');
    await openReview(user);

    expect(textbox(messages.sampleCollectionHoursBn).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(textbox(messages.sampleCollectionHoursBn));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('shows the amount only for subsidized and paid tests', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup(null);
    await ready();

    expect(screen.queryByRole('textbox', { name: messages.costAmount })).toBeNull();
    expect(screen.queryByRole('textbox', { name: messages.priceSource })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: messages.priceConfirm })).toBeNull();

    await user.selectOptions(combobox(messages.costType), 'free');

    expect(screen.queryByRole('textbox', { name: messages.costAmount })).toBeNull();
    expect(textbox(messages.priceSource)).toBeDefined();
    expect(screen.getByRole('checkbox', { name: messages.priceConfirm })).toBeDefined();

    await user.selectOptions(combobox(messages.costType), 'paid');

    expect(textbox(messages.costAmount)).toBeDefined();
  });

  it('rejects an amount it cannot read', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    await replace(user, messages.costAmount, '1,500');
    await openReview(user);

    expect(textbox(messages.costAmount).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(textbox(messages.costAmount));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('requires an amount and a source before marking a price verified', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    await user.clear(textbox(messages.priceSource));
    await user.click(screen.getByRole('checkbox', { name: messages.priceConfirm }));
    await openReview(user);

    const confirmation = screen.getByRole('checkbox', { name: messages.priceConfirm });

    expect(screen.getByText(messages.priceConfirmError)).toBeDefined();
    expect(confirmation.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(confirmation);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('keeps the previous verification date for an unchanged price', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    await openReview(user);

    const date = new Intl.DateTimeFormat('en', {
      dateStyle: 'medium',
      timeZone: 'Asia/Dhaka',
    }).format(new Date(verifiedAt));

    expect(summary(messages.priceVerification)).toBe(`${messages.verificationKept} ${date}`);
  });

  it.each([
    { name: 'amount', field: 'costAmount', value: '200' },
    { name: 'source', field: 'priceSource', value: 'Notice board' },
  ] as const)(
    'warns that a changed $name removes the previous verification',
    async ({ field, value }) => {
      const user = userEvent.setup();
      const messages = getStaffTestEditorMessages('en');
      setup();
      await ready();

      await replace(user, messages[field], value);
      await openReview(user);

      expect(summary(messages.priceVerification)).toBe(messages.verificationRemoved);
    },
  );

  it('reports an unverified price as not verified', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup({ ...test, price_verified_at: null });
    await ready();

    await openReview(user);

    expect(summary(messages.priceVerification)).toBe(messages.notVerified);
  });

  it('drops hidden price details when the price is cleared', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    await user.click(screen.getByRole('checkbox', { name: messages.priceConfirm }));
    await user.selectOptions(combobox(messages.costType), '');
    await confirmSave(user);

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      ...unchangedChange,
      costType: null,
      costAmount: null,
      priceSource: null,
      priceVerified: false,
    });
  });

  it.each([
    {
      name: 'departments',
      fail: () => departmentsMock.mockResolvedValueOnce({ status: 'unavailable' }),
    },
    { name: 'rooms', fail: () => roomsMock.mockResolvedValueOnce({ status: 'forbidden' }) },
  ])('blocks saving when $name fail to load and offers a retry', async ({ fail }) => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    fail();
    setup();

    expect(await screen.findByText(messages.optionsUnavailable)).toBeDefined();
    expect(screen.getByRole('button', { name: messages.review }).hasAttribute('disabled')).toBe(
      true,
    );

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.retryOptions }));
    await ready();

    expect(screen.queryByText(messages.optionsUnavailable)).toBeNull();
    expect(departmentsMock).toHaveBeenCalledTimes(2);
    expect(roomsMock).toHaveBeenCalledTimes(2);
  });

  it('blocks saving when a list request rejects', async () => {
    const messages = getStaffTestEditorMessages('en');
    roomsMock.mockRejectedValueOnce(new Error('Network failure'));
    setup();

    expect(await screen.findByText(messages.optionsUnavailable)).toBeDefined();
  });

  it('cancels both list requests when closed', () => {
    departmentsMock.mockReturnValue(new Promise<StaffDepartmentsResult>(() => {}));
    roomsMock.mockReturnValue(new Promise<StaffRoomsResult>(() => {}));
    const { unmount } = setup();

    const departmentsSignal = departmentsMock.mock.calls[0]?.[2];
    const roomsSignal = roomsMock.mock.calls[0]?.[2];
    unmount();

    expect(departmentsSignal?.aborted).toBe(true);
    expect(roomsSignal?.aborted).toBe(true);
  });

  it('allows returning from review without losing changes or sending a request', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup();
    await ready();

    await replace(user, messages.nameEn, 'Updated Test');
    await openReview(user);
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(screen.getByDisplayValue('Updated Test')).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    const pending = deferred<StaffTestSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await openReview(user);

    const confirmButton = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(confirmButton.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve({ status: 'saved', data: test });
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('false');
  });

  it.each(['invalid', 'slug-conflict', 'unavailable'] as const)(
    'preserves entered values after %s without automatically retrying',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffTestEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await replace(user, messages.nameEn, 'Edited Test');
      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.getByDisplayValue('Edited Test')).toBeDefined();
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    'conflict',
    'outcome-unknown',
    'test-not-found',
    'room-not-found',
    'department-not-found',
    'revision-limit',
  ] as const)('requires reloading after %s before another save', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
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

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(test.test_id);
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
    const messages = getStaffTestEditorMessages('en');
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

  it('does not submit a test belonging to another hospital', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    setup({ ...test, hospital_id: otherHospitalId });
    await ready();

    await openReview(user);

    expect(screen.getByText(messages['hospital-not-found'])).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('treats an unexpected request rejection as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected request failure'));
    setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
  });

  it('ignores a save response after unmounting', async () => {
    const user = userEvent.setup();
    const pending = deferred<StaffTestSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount, props } = setup();
    await ready();

    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve({ status: 'saved', data: test });
    });

    expect(screen.queryByRole('form')).toBeNull();
    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('preserves unsaved values when the language changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    const { rerender, props } = setup();
    await ready();

    await replace(user, messages.nameEn, 'Unsaved Test');

    preferences.locale = 'bn';
    rerender(<StaffTestEditor {...props} />);

    expect(
      screen.getByRole('heading', { name: getStaffTestEditorMessages('bn').edit }),
    ).toBeDefined();
    expect(screen.getByDisplayValue('Unsaved Test')).toBeDefined();
    expect(departmentsMock).toHaveBeenCalledTimes(1);
    expect(roomsMock).toHaveBeenCalledTimes(1);
  });

  it('shows the saved test after loading the current list', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    const listed: StaffTest[] = ['First', 'Second', 'Third'].map((name, index) => ({
      ...test,
      test_id: `b3000000-0000-4000-8000-00000000000${index}`,
      slug: `test-${index}`,
      name_en: `${name} test`,
    }));
    const [first, target, third] = listed as [StaffTest, StaffTest, StaffTest];
    const saved = { ...target, is_active: false, revision: target.revision + 1 };

    testsMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, tests: listed },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          tests: [first, saved, third],
        },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: saved });

    render(
      <StaffTestList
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

  it('opens from the test list and uses the freshly loaded revision after a save', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    const updatedTest: StaffTest = { ...test, name_en: 'Updated Test', revision: 4 };

    testsMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, tests: [test] },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, tests: [updatedTest] },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: updatedTest });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${test.name_en}` }),
    );
    await ready();

    expect(screen.queryByRole('button', { name: messages.create })).toBeNull();

    await replace(user, messages.nameEn, updatedTest.name_en);
    await confirmSave(user);

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ testId: test.test_id, expectedRevision: 3 }),
    );

    await user.click(screen.getByRole('button', { name: messages.reload }));
    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${updatedTest.name_en}` }),
    );
    await ready();
    await confirmSave(user);

    expect(saveMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ testId: test.test_id, expectedRevision: 4 }),
    );
    expect(testsMock).toHaveBeenCalledTimes(2);
  });

  it('opens an empty editor from the test list and returns to the list on cancel', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestEditorMessages('en');
    testsMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, tests: [test] },
    });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(await screen.findByRole('button', { name: messages.create }));

    expect(screen.getByRole('heading', { name: messages.create })).toBeDefined();
    expect(textbox(messages.slug)).toHaveProperty('value', '');
    expect(screen.queryByText(test.name_en)).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(screen.getByText(test.name_en)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('offers deletion only to a super admin editing a saved test', async () => {
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffTestEditorMessages(preferences.locale).review;
    const saved = setup();

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();

    saved.rerender(<StaffTestEditor {...saved.props} canDelete />);
    expect(await screen.findByRole('button', { name: deletion.delete })).toBeTruthy();

    cleanup();
    const created = setup(null);
    created.rerender(<StaffTestEditor {...created.props} canDelete />);

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();
  });

  it('locks the form while deleting the test and reloads the list afterwards', async () => {
    vi.mocked(sendStaffDeletion).mockResolvedValue({ status: 'deleted' });
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffTestEditorMessages(preferences.locale).review;
    const user = userEvent.setup();
    const { container, rerender, props } = setup();

    rerender(<StaffTestEditor {...props} canDelete />);
    await user.click(await screen.findByRole('button', { name: deletion.delete }));

    const fields = container.querySelector('fieldset');
    expect(fields?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: review })).toBeNull();

    await user.click(screen.getByRole('button', { name: deletion.cancel }));
    expect(fields?.disabled).toBe(false);
    expect(screen.getByRole('button', { name: review })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: deletion.delete }));
    await user.click(screen.getByRole('button', { name: deletion.confirm }));

    expect(vi.mocked(sendStaffDeletion)).toHaveBeenCalledExactlyOnceWith('test', {
      hospitalId: hospitalId,
      recordId: test.test_id,
      expectedRevision: test.revision,
    });
    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([true, false])(
    'passes the delete permission %s from the test list to its editor',
    async (canDelete) => {
      const user = userEvent.setup();
      const messages = getStaffTestEditorMessages('en');
      const deletion = getStaffDeletionMessages('en');

      testsMock.mockResolvedValue({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, tests: [test] },
      });

      render(
        <StaffTestList
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: `${messages.edit}: ${test.name_en}` }),
      );
      await screen.findByRole('button', { name: messages.review });

      expect(screen.queryByRole('button', { name: deletion.delete }) !== null).toBe(canDelete);
    },
  );
});
