// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendStaffDeletion } from '@/features/staff-deletion/services/send-staff-deletion';
import { fetchStaffRooms } from '@/features/staff-rooms/services/fetch-staff-rooms';
import type { StaffRoom } from '@/features/staff-rooms/types/staff-room';
import type { StaffRoomsResult } from '@/features/staff-rooms/types/staff-rooms-result';
import { fetchStaffTests } from '@/features/staff-tests/services/fetch-staff-tests';
import type { StaffTest } from '@/features/staff-tests/types/staff-test';
import type { StaffTestsResult } from '@/features/staff-tests/types/staff-tests-result';
import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import { getStaffNoticeEditorMessages } from '@/shared/i18n/get-staff-notice-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffNotices } from '../services/fetch-staff-notices';
import { sendStaffNoticeChange } from '../services/send-staff-notice-change';
import type { StaffNotice } from '../types/staff-notice';
import type { StaffNoticeSaveResult } from '../types/staff-notice-save-result';
import { StaffNoticeEditor } from './StaffNoticeEditor';
import { StaffNoticeList } from './StaffNoticeList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('@/features/staff-deletion/services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

vi.mock('../services/send-staff-notice-change', () => ({
  sendStaffNoticeChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-notices', () => ({
  fetchStaffNotices: vi.fn(),
}));

vi.mock('@/features/staff-tests/services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

vi.mock('@/features/staff-rooms/services/fetch-staff-rooms', () => ({
  fetchStaffRooms: vi.fn(),
}));

const saveMock = vi.mocked(sendStaffNoticeChange);
const noticesMock = vi.mocked(fetchStaffNotices);
const testsMock = vi.mocked(fetchStaffTests);
const roomsMock = vi.mocked(fetchStaffRooms);
const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const createdNoticeId = 'b5000000-0000-4000-8000-000000000001';

const xray: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  payment_room_id: null,
  slug: 'x-ray',
  name_bn: 'এক্স-রে',
  name_en: 'X-ray',
  explanation_bn: 'বুকের ছবি তোলা হয়।',
  explanation_en: 'An image of the chest is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  is_active: true,
  revision: 2,
};

const oldTest: StaffTest = {
  ...xray,
  test_id: '40000000-0000-4000-8000-000000000002',
  slug: 'old-test',
  name_bn: 'পুরোনো পরীক্ষা',
  name_en: 'Old test',
  is_active: false,
};

const room: StaffRoom = {
  room_id: '30000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: null,
  slug: 'room-101',
  name_bn: 'কক্ষ ১০১',
  name_en: 'Room 101',
  building_name_bn: 'প্রধান ভবন',
  building_name_en: 'Main Building',
  floor_number: 1,
  floor_label_bn: 'প্রথম তলা',
  floor_label_en: 'First Floor',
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
  revision: 1,
};

const notice: StaffNotice = {
  notice_id: '70000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  test_id: xray.test_id,
  room_id: null,
  title_bn: 'এক্স-রে বন্ধ',
  title_en: 'X-ray closed',
  message_bn: 'মেশিন মেরামত চলছে।',
  message_en: 'The machine is under repair.',
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00.123456+00:00',
  ends_at: '2026-11-22T12:00:00+00:00',
  is_active: true,
  revision: 3,
};

const unchangedChange = {
  hospitalId,
  noticeId: notice.notice_id,
  testId: xray.test_id,
  roomId: null,
  titleBn: notice.title_bn,
  titleEn: notice.title_en,
  messageBn: notice.message_bn,
  messageEn: notice.message_en,
  noticeType: 'service_unavailable',
  startsAt: notice.starts_at,
  endsAt: notice.ends_at,
  isActive: true,
  expectedRevision: 3,
};

function testsResult(): StaffTestsResult {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, tests: [xray, oldTest] },
  };
}

function roomsResult(): StaffRoomsResult {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, rooms: [room] },
  };
}

function setup(initial: StaffNotice | null = notice) {
  const props = {
    userId,
    hospitalId,
    canDelete: false,
    notice: initial,
    onCancel: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return { ...render(<StaffNoticeEditor {...props} />), props };
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function messagesNow() {
  return getStaffNoticeEditorMessages(preferences.locale);
}

function textbox(name: string) {
  return screen.getByRole('textbox', { name });
}

function timeInput(name: string) {
  return screen.getByLabelText(name) as HTMLInputElement;
}

function combobox(name: string) {
  return screen.getByRole('combobox', { name }) as HTMLSelectElement;
}

async function ready() {
  const review = await screen.findByRole('button', { name: messagesNow().review });

  await vi.waitFor(() => {
    expect(review.hasAttribute('disabled')).toBe(false);
  });
}

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, value: string) {
  await user.click(textbox(name));
  await user.paste(value);
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: messagesNow().review }));
  await user.click(screen.getByRole('button', { name: messagesNow().confirm }));
}

function summary(label: string) {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;
}

function dhaka(value: string) {
  return new Intl.DateTimeFormat(preferences.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(value));
}

describe('StaffNoticeEditor', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    saveMock.mockReset();
    noticesMock.mockReset();
    testsMock.mockReset();
    roomsMock.mockReset();
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    testsMock.mockResolvedValue(testsResult());
    roomsMock.mockResolvedValue(roomsResult());
    saveMock.mockResolvedValue({ status: 'saved', data: notice });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)(
    'shows an existing notice in Dhaka time and saves it unchanged in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffNoticeEditorMessages(locale);
      const user = userEvent.setup();
      const { props } = setup();
      await ready();

      expect(screen.getByRole('heading', { name: messages.edit })).toBeDefined();
      expect(testsMock).toHaveBeenCalledExactlyOnceWith(
        userId,
        { hospitalId },
        expect.any(AbortSignal),
      );
      expect(roomsMock).toHaveBeenCalledExactlyOnceWith(
        userId,
        { hospitalId },
        expect.any(AbortSignal),
      );
      expect(combobox(messages.noticeType).value).toBe('service_unavailable');
      expect(combobox(messages.test).value).toBe(xray.test_id);
      expect(combobox(messages.room).value).toBe('');
      expect(timeInput(messages.startsAt).value).toBe('2026-11-21T09:00');
      expect(timeInput(messages.endsAt).value).toBe('2026-11-22T18:00');

      await user.click(screen.getByRole('button', { name: messages.review }));

      expect(summary(messages.noticeType)).toBe(messages.service_unavailable);
      expect(summary(messages.test)).toBe(locale === 'bn' ? xray.name_bn : xray.name_en);
      expect(summary(messages.room)).toBe(messages.noRoom);
      expect(summary(messages.startsAt)).toBe(dhaka(notice.starts_at));
      expect(summary(messages.endsAt)).toBe(dhaka(notice.ends_at ?? ''));
      expect(summary(messages.active)).toBe(messages.activeValue);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));
      expect(saveMock).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages.saved)).toBeDefined();
      expect(saveMock).toHaveBeenCalledExactlyOnceWith(unchangedChange);
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(notice.notice_id);
    },
  );

  it('shows and reviews Dhaka times on a device set to another time zone', async () => {
    const deviceTimeZone = process.env.TZ;
    process.env.TZ = 'America/New_York';

    try {
      const user = userEvent.setup();
      const messages = getStaffNoticeEditorMessages('en');
      setup();
      await ready();

      expect(timeInput(messages.startsAt).value).toBe('2026-11-21T09:00');

      await user.click(screen.getByRole('button', { name: messages.review }));

      expect(summary(messages.startsAt)).toBe('Nov 21, 2026, 9:00 AM');
      expect(summary(messages.endsAt)).toBe('Nov 22, 2026, 6:00 PM');
    } finally {
      process.env.TZ = deviceTimeZone;
    }
  });

  it('creates a linked notice that starts when saved', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    const created: StaffNotice = {
      ...notice,
      notice_id: createdNoticeId,
      room_id: room.room_id,
      notice_type: 'relocation',
      title_bn: 'কক্ষ বদল',
      title_en: 'Room moved',
      message_bn: 'এক্স-রে এখন কক্ষ ১০১-এ।',
      message_en: 'X-ray is now in Room 101.',
      ends_at: '2099-01-01T04:00:00+00:00',
      revision: 0,
    };
    saveMock.mockResolvedValue({ status: 'saved', data: created });
    const { props } = setup(null);
    await ready();

    expect(screen.getByRole('heading', { name: messages.create })).toBeDefined();
    expect(timeInput(messages.startsAt).value).toBe('');

    await user.selectOptions(combobox(messages.noticeType), 'relocation');
    await fill(user, messages.titleBn, 'কক্ষ বদল');
    await fill(user, messages.titleEn, '  Room moved  ');
    await fill(user, messages.messageBn, 'এক্স-রে এখন কক্ষ ১০১-এ।');
    await fill(user, messages.messageEn, 'X-ray is now in Room 101.');
    await user.selectOptions(combobox(messages.test), xray.test_id);
    await user.selectOptions(combobox(messages.room), room.room_id);
    fireEvent.change(timeInput(messages.endsAt), { target: { value: '2099-01-01T10:00' } });
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(summary(messages.noticeType)).toBe(messages.relocation);
    expect(summary(messages.room)).toBe(room.name_en);
    expect(summary(messages.startsAt)).toBe(messages.startsNow);
    expect(summary(messages.endsAt)).toBe(dhaka('2099-01-01T10:00:00+06:00'));

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      noticeId: null,
      testId: xray.test_id,
      roomId: room.room_id,
      titleBn: 'কক্ষ বদল',
      titleEn: 'Room moved',
      messageBn: 'এক্স-রে এখন কক্ষ ১০১-এ।',
      messageEn: 'X-ray is now in Room 101.',
      noticeType: 'relocation',
      startsAt: null,
      endsAt: '2099-01-01T10:00:00+06:00',
      isActive: true,
      expectedRevision: null,
    });

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(createdNoticeId);
  }, 15_000);

  it('converts a changed start and end from Dhaka time and can deactivate', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    setup();
    await ready();

    fireEvent.change(timeInput(messages.startsAt), { target: { value: '2026-11-25T08:00' } });
    fireEvent.change(timeInput(messages.endsAt), { target: { value: '' } });
    await user.click(screen.getByRole('checkbox', { name: messages.active }));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(summary(messages.endsAt)).toBe(messages.noEnd);
    expect(summary(messages.active)).toBe(messages.inactiveValue);

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      ...unchangedChange,
      startsAt: '2026-11-25T08:00:00+06:00',
      endsAt: null,
      isActive: false,
    });
  });

  it('rejects blank text and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    setup(null);
    await ready();

    await fill(user, messages.titleEn, 'Title');
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(textbox(messages.titleBn).getAttribute('aria-invalid')).toBe('true');
    expect(textbox(messages.titleEn).getAttribute('aria-invalid')).toBeNull();
    expect(textbox(messages.messageBn).getAttribute('aria-invalid')).toBe('true');
    expect(textbox(messages.messageEn).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(textbox(messages.titleBn));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('requires the end to be after the start', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    setup();
    await ready();

    fireEvent.change(timeInput(messages.endsAt), { target: { value: '2026-11-21T09:00' } });
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.endError)).toBeDefined();
    expect(timeInput(messages.endsAt).getAttribute('aria-invalid')).toBe('true');
    expect(timeInput(messages.startsAt).getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(timeInput(messages.endsAt));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('requires a future end for a notice that starts when saved', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    setup();
    await ready();

    fireEvent.change(timeInput(messages.startsAt), { target: { value: '' } });
    fireEvent.change(timeInput(messages.endsAt), { target: { value: '2020-01-01T10:00' } });
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.endError)).toBeDefined();
    expect(document.activeElement).toBe(timeInput(messages.endsAt));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('labels inactive tests in the options', async () => {
    setup();
    await ready();

    expect(
      screen.getByRole('option', {
        name: `${oldTest.name_en} ${getStaffNoticeEditorMessages('en').inactiveOption}`,
      }),
    ).toBeDefined();
  });

  it('blocks saving until the tests and rooms load and offers a retry after a failure', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    roomsMock.mockResolvedValueOnce({ status: 'unavailable' });
    setup();

    expect(await screen.findByText(messages.optionsUnavailable)).toBeDefined();
    expect(screen.getByRole('button', { name: messages.review }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(combobox(messages.test).disabled).toBe(true);

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.retryOptions }));
    await ready();

    expect(testsMock).toHaveBeenCalledTimes(2);
    expect(roomsMock).toHaveBeenCalledTimes(2);
    expect(combobox(messages.test).disabled).toBe(false);
  });

  it('shows that the options are loading', () => {
    testsMock.mockReturnValue(new Promise<StaffTestsResult>(() => {}));
    setup();

    expect(screen.getByText(messagesNow().optionsLoading)).toBeDefined();
    expect(
      screen.getByRole('button', { name: messagesNow().review }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('cancels the option requests when closed', () => {
    testsMock.mockReturnValue(new Promise<StaffTestsResult>(() => {}));
    const { unmount } = setup();

    const testsSignal = testsMock.mock.calls[0]?.[2];
    const roomsSignal = roomsMock.mock.calls[0]?.[2];
    unmount();

    expect(testsSignal?.aborted).toBe(true);
    expect(roomsSignal?.aborted).toBe(true);
  });

  it('returns from review without losing changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    setup();
    await ready();

    await user.clear(textbox(messages.titleEn));
    await fill(user, messages.titleEn, 'X-ray room closed');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(textbox(messages.titleEn)).toHaveProperty('value', 'X-ray room closed');
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    const { props } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    const pending = deferred<StaffNoticeSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirm = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve({ status: 'saved', data: notice });
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
  });

  it.each(['invalid', 'unavailable'] as const)(
    'keeps editing after a %s save without retrying',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffNoticeEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    'conflict',
    'outcome-unknown',
    'notice-not-found',
    'test-not-found',
    'room-not-found',
    'revision-limit',
  ] as const)('requires the current list after %s', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages[status])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(notice.notice_id);
  });

  it.each([
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('asks for an account check after %s', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await confirmSave(user);
    await user.click(await screen.findByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('does not submit a notice belonging to another hospital', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    setup({ ...notice, hospital_id: otherHospitalId });
    await ready();

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages['hospital-not-found'])).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('treats an unexpected request rejection as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected failure'));
    setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
  });

  it('ignores a save response after closing', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    const pending = deferred<StaffNoticeSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount } = setup();
    await ready();

    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve({ status: 'saved', data: notice });
    });

    expect(screen.queryByText(messages.saved)).toBeNull();
  });

  it('keeps unsaved values when the language changes', async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await ready();

    await user.clear(textbox(messagesNow().titleEn));
    await fill(user, messagesNow().titleEn, 'Changed title');

    preferences.locale = 'bn';
    rerender(<StaffNoticeEditor {...props} />);

    expect(textbox(messagesNow().titleEn)).toHaveProperty('value', 'Changed title');
    expect(testsMock).toHaveBeenCalledTimes(1);
  });

  it('opens from the notice list and shows the saved notice after loading the current list', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    const listed: StaffNotice[] = ['First', 'Second', 'Third'].map((name, index) => ({
      ...notice,
      notice_id: `b6000000-0000-4000-8000-00000000000${index}`,
      title_en: `${name} notice`,
    }));
    const [first, target, third] = listed as [StaffNotice, StaffNotice, StaffNotice];
    const saved = { ...target, is_active: false, revision: target.revision + 1 };

    noticesMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, notices: listed },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, notices: [first, saved, third] },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: saved });

    render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${target.title_en}` }),
    );
    await ready();
    await user.click(screen.getByRole('checkbox', { name: messages.active }));
    await confirmSave(user);
    await screen.findByText(messages.saved);

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({ noticeId: target.notice_id, expectedRevision: 3, isActive: false }),
    );
    expect(scrollIntoView).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.reload }));

    const editButton = await screen.findByRole('button', {
      name: `${messages.edit}: ${target.title_en}`,
    });

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(editButton.closest('li'));
    expect(document.activeElement).toBe(editButton);
  });

  it('opens an empty editor from the notice list and returns to the list on cancel', async () => {
    const user = userEvent.setup();
    const messages = getStaffNoticeEditorMessages('en');
    noticesMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, notices: [notice] },
    });

    render(
      <StaffNoticeList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(await screen.findByRole('button', { name: messages.create }));

    expect(screen.getByRole('heading', { name: messages.create })).toBeDefined();
    expect(screen.queryByText(notice.title_en)).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(screen.getByText(notice.title_en)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('offers deletion only to a super admin editing a saved notice', async () => {
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffNoticeEditorMessages(preferences.locale).review;
    const saved = setup();

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();

    saved.rerender(<StaffNoticeEditor {...saved.props} canDelete />);
    expect(await screen.findByRole('button', { name: deletion.delete })).toBeTruthy();

    cleanup();
    const created = setup(null);
    created.rerender(<StaffNoticeEditor {...created.props} canDelete />);

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();
  });

  it('locks the form while deleting the notice and reloads the list afterwards', async () => {
    vi.mocked(sendStaffDeletion).mockResolvedValue({ status: 'deleted' });
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffNoticeEditorMessages(preferences.locale).review;
    const user = userEvent.setup();
    const { container, rerender, props } = setup();

    rerender(<StaffNoticeEditor {...props} canDelete />);
    await user.click(await screen.findByRole('button', { name: deletion.delete }));

    const fields = container.querySelector('fieldset');
    expect(fields?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: review })).toBeNull();

    await user.click(screen.getByRole('button', { name: deletion.cancel }));
    expect(fields?.disabled).toBe(false);
    expect(screen.getByRole('button', { name: review })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: deletion.delete }));
    await user.click(screen.getByRole('button', { name: deletion.confirm }));

    expect(vi.mocked(sendStaffDeletion)).toHaveBeenCalledExactlyOnceWith('notice', {
      hospitalId: hospitalId,
      recordId: notice.notice_id,
      expectedRevision: notice.revision,
    });
    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([true, false])(
    'passes the delete permission %s from the notice list to its editor',
    async (canDelete) => {
      const user = userEvent.setup();
      const messages = getStaffNoticeEditorMessages('en');
      const deletion = getStaffDeletionMessages('en');

      noticesMock.mockResolvedValue({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, notices: [notice] },
      });

      render(
        <StaffNoticeList
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: `${messages.edit}: ${notice.title_en}` }),
      );
      await screen.findByRole('button', { name: messages.review });

      expect(screen.queryByRole('button', { name: deletion.delete }) !== null).toBe(canDelete);
    },
  );
});
