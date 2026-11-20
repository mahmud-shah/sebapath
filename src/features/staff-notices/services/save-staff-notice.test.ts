import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffNotice } from './save-staff-notice';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);
const getUser = vi.fn();
const rpc = vi.fn();
const accessRequest = vi.fn();
const saveRequest = vi.fn();
const cookies = { getAll: vi.fn(() => []), setAll: vi.fn() };

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const noticeId = 'a2000000-0000-4000-8000-000000000001';
const otherNoticeId = 'a2000000-0000-4000-8000-000000000002';
const testId = '40000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  noticeId: null,
  testId: null,
  roomId: null,
  titleBn: 'এক্স-রে বন্ধ',
  titleEn: 'X-ray closed',
  messageBn: 'মেশিন মেরামত চলছে।',
  messageEn: 'The machine is under repair.',
  noticeType: 'service_unavailable',
  startsAt: null,
  endsAt: null,
  isActive: true,
  expectedRevision: null,
};

const saved = {
  notice_id: noticeId,
  hospital_id: hospitalId,
  test_id: null,
  room_id: null,
  title_bn: change.titleBn,
  title_en: change.titleEn,
  message_bn: change.messageBn,
  message_en: change.messageEn,
  notice_type: change.noticeType,
  starts_at: '2026-11-21T03:00:00.123456+00:00',
  ends_at: null,
  is_active: true,
  revision: 0,
};

const scheduled = {
  ...change,
  noticeId,
  testId,
  roomId,
  startsAt: '2026-11-21T09:00:00.123456+06:00',
  endsAt: '2026-11-22T09:00:00+06:00',
  expectedRevision: 2,
};

const savedScheduled = {
  ...saved,
  test_id: testId,
  room_id: roomId,
  starts_at: '2026-11-21T03:00:00.123456+00:00',
  ends_at: '2026-11-22T03:00:00+00:00',
  revision: 3,
};

function access(role: 'super-admin' | 'hospital-admin' | 'none', hospitalIds: string[] = []) {
  return {
    data: { user_id: userId, role, hospital_ids: hospitalIds },
    error: null,
  };
}

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('saveStaffNotice', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });
    accessRequest.mockResolvedValue(access('super-admin'));
    saveRequest.mockResolvedValue({ data: saved, error: null });
    rpc.mockImplementation((name: string) => {
      if (name === 'get_staff_access') {
        return { abortSignal: accessRequest };
      }
      if (name === 'save_staff_notice') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it('rejects invalid input before creating a client', async () => {
    expect(await saveStaffNotice(cookies, { ...change, expectedRevision: 0 })).toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('creates a notice with the caller cookie adapter and exact RPC parameters', async () => {
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'saved', data: saved });
    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_notice', {
      p_hospital_id: hospitalId,
      p_notice_id: null,
      p_test_id: null,
      p_room_id: null,
      p_title_bn: change.titleBn,
      p_title_en: change.titleEn,
      p_message_bn: change.messageBn,
      p_message_en: change.messageEn,
      p_notice_type: change.noticeType,
      p_starts_at: null,
      p_ends_at: null,
      p_is_active: true,
      p_expected_revision: null,
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends trimmed text', async () => {
    expect(await saveStaffNotice(cookies, { ...change, titleEn: '  X-ray closed  ' })).toEqual({
      status: 'saved',
      data: saved,
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_notice',
      expect.objectContaining({ p_title_en: 'X-ray closed' }),
    );
  });

  it('sends links, times and the expected revision for an update', async () => {
    saveRequest.mockResolvedValue({ data: savedScheduled, error: null });

    expect(await saveStaffNotice(cookies, scheduled)).toEqual({
      status: 'saved',
      data: savedScheduled,
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_notice',
      expect.objectContaining({
        p_notice_id: noticeId,
        p_test_id: testId,
        p_room_id: roomId,
        p_starts_at: scheduled.startsAt,
        p_ends_at: scheduled.endsAt,
        p_expected_revision: 2,
      }),
    );
  });

  it('accepts the database start time for a notice that starts when saved', async () => {
    const data = { ...saved, starts_at: '2030-01-01T00:00:00.000001+00:00' };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'saved', data });
  });

  it.each([
    { name: 'test', patch: { test_id: null } },
    { name: 'room', patch: { room_id: null } },
    { name: 'Bangla title', patch: { title_bn: 'অন্য শিরোনাম' } },
    { name: 'English title', patch: { title_en: 'Other title' } },
    { name: 'Bangla message', patch: { message_bn: 'অন্য বার্তা' } },
    { name: 'English message', patch: { message_en: 'Other message' } },
    { name: 'type', patch: { notice_type: 'general' } },
    { name: 'start', patch: { starts_at: '2026-11-21T03:00:00.123457+00:00' } },
    { name: 'end', patch: { ends_at: null } },
    { name: 'active state', patch: { is_active: false } },
    { name: 'notice', patch: { notice_id: otherNoticeId } },
  ])('does not report success when the saved $name differs', async ({ patch }) => {
    saveRequest.mockResolvedValue({ data: { ...savedScheduled, ...patch }, error: null });

    expect(await saveStaffNotice(cookies, scheduled)).toEqual({ status: 'outcome-unknown' });
  });

  it('allows an administrator assigned to the requested hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects access without the requested hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles %s before the write', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffNotice(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  ])('handles the access rejection %s without writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'unknown', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('does not trust an access error message with an unexpected SQLSTATE', async () => {
    accessRequest.mockResolvedValue(failure('XX000', 'MFA_REQUIRED'));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([4, 5])('accepts an unchanged or incremented revision: %s', async (revision) => {
    const data = { ...saved, revision };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffNotice(cookies, { ...change, noticeId, expectedRevision: 4 })).toEqual({
      status: 'saved',
      data,
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_notice',
      expect.objectContaining({ p_notice_id: noticeId, p_expected_revision: 4 }),
    );
  });

  it('accepts deactivation with matching returned status', async () => {
    const data = { ...saved, is_active: false, revision: 1 };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(
      await saveStaffNotice(cookies, {
        ...change,
        noticeId,
        expectedRevision: 0,
        isActive: false,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'NOTICE_CHANGE_CONFLICT', 'conflict'],
    ['22023', 'INVALID_NOTICE_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'NOTICE_NOT_FOUND', 'notice-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
    ['22023', 'ROOM_NOT_FOUND', 'room-not-found'],
    ['22023', 'NOTICE_REVISION_LIMIT', 'revision-limit'],
  ])('maps the save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'NOTICE_CHANGE_CONFLICT'],
    ['P0001', 'Unexpected database detail'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error as an uncertain outcome', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    { ...saved, hospital_id: otherHospitalId },
    { ...saved, title_en: 'Different title' },
    { ...saved, test_id: testId },
    { ...saved, is_active: false },
    { ...saved, revision: 1 },
    { ...saved, revision: '0' },
    { ...saved, extra: true },
  ])('does not report success for a malformed or mismatched creation response', async (data) => {
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it('rejects an update response for another notice', async () => {
    saveRequest.mockResolvedValue({
      data: { ...saved, notice_id: otherNoticeId, revision: 1 },
      error: null,
    });
    expect(await saveStaffNotice(cookies, { ...change, noticeId, expectedRevision: 0 })).toEqual({
      status: 'outcome-unknown',
    });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision: %s',
    async (revision) => {
      saveRequest.mockResolvedValue({ data: { ...saved, revision }, error: null });
      expect(await saveStaffNotice(cookies, { ...change, noticeId, expectedRevision: 4 })).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...saved, revision: Number.MAX_SAFE_INTEGER };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(
      await saveStaffNotice(cookies, {
        ...change,
        noticeId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('handles client creation failures before attempting a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('handles authentication request failures before attempting a write', async () => {
    getUser.mockRejectedValue(new Error('Private authentication detail'));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles access request timeouts before attempting a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry a save after a lost response',
    async (error) => {
      saveRequest.mockRejectedValue(error);
      expect(await saveStaffNotice(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
