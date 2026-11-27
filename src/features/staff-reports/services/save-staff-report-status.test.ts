import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffReportStatus } from './save-staff-report-status';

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
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const reportId = '30000000-0000-4000-8000-00000000000a';
const otherReportId = '30000000-0000-4000-8000-000000000002';

const change = { hospitalId, reportId, status: 'reviewed', expectedRevision: 2 };

const saved = { report_id: reportId, hospital_id: hospitalId, status: 'reviewed', revision: 3 };

function access(role: 'super-admin' | 'hospital-admin' | 'none', hospitalIds: string[] = []) {
  return {
    data: { user_id: userId, role, hospital_ids: hospitalIds },
    error: null,
  };
}

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('saveStaffReportStatus', () => {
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
      if (name === 'set_staff_broker_report_status') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it.each([
    { name: 'nothing', input: null },
    { name: 'a null revision', input: { ...change, expectedRevision: null } },
    { name: 'an unknown status', input: { ...change, status: 'done' } },
    { name: 'an extra field', input: { ...change, note: 'x' } },
  ])('rejects $name before creating a client', async ({ input }) => {
    expect(await saveStaffReportStatus(cookies, input)).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('saves with the caller cookie adapter and exact RPC parameters', async () => {
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'saved', data: saved });
    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'set_staff_broker_report_status', {
      p_hospital_id: hospitalId,
      p_report_id: reportId,
      p_status: 'reviewed',
      p_expected_revision: 2,
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('normalizes IDs before saving', async () => {
    expect(
      await saveStaffReportStatus(cookies, {
        ...change,
        hospitalId: hospitalId.toUpperCase(),
        reportId: reportId.toUpperCase(),
      }),
    ).toEqual({ status: 'saved', data: saved });
    expect(rpc).toHaveBeenLastCalledWith(
      'set_staff_broker_report_status',
      expect.objectContaining({ p_hospital_id: hospitalId, p_report_id: reportId }),
    );
  });

  it('allows an administrator assigned to the requested hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId.toUpperCase()]));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects access without the requested hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles %s before the write', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  ])('handles the access rejection %s without writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'unknown', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('does not trust an access error message with an unexpected SQLSTATE', async () => {
    accessRequest.mockResolvedValue(failure('XX000', 'MFA_REQUIRED'));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('accepts an unchanged report with its current revision', async () => {
    const data = { ...saved, revision: 2 };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'saved', data });
  });

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...saved, revision: Number.MAX_SAFE_INTEGER };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(
      await saveStaffReportStatus(cookies, {
        ...change,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'REPORT_CHANGE_CONFLICT', 'conflict'],
    ['22023', 'INVALID_REPORT_CHANGE', 'invalid'],
    ['22023', 'REPORT_NOT_FOUND', 'report-not-found'],
    ['22023', 'REPORT_REVISION_LIMIT', 'revision-limit'],
  ])('maps the save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'REPORT_CHANGE_CONFLICT'],
    ['22023', 'REPORT_CHANGE_CONFLICT'],
    ['P0001', 'REPORT_NOT_FOUND'],
    ['42501', 'INVALID_REPORT_CHANGE'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error as an uncertain outcome', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: 'no data', data: null },
    { name: 'another hospital', data: { ...saved, hospital_id: otherHospitalId } },
    { name: 'another report', data: { ...saved, report_id: otherReportId } },
    { name: 'another status', data: { ...saved, status: 'closed' } },
    { name: 'an older revision', data: { ...saved, revision: 1 } },
    { name: 'a skipped revision', data: { ...saved, revision: 4 } },
    { name: 'a text revision', data: { ...saved, revision: '3' } },
    { name: 'an extra field', data: { ...saved, extra: true } },
  ])('does not report success for a response with $name', async ({ data }) => {
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('handles client creation failures before attempting a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('handles authentication request failures before attempting a write', async () => {
    getUser.mockRejectedValue(new Error('Private authentication detail'));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles access request timeouts before attempting a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry a save after a lost response',
    async (error) => {
      saveRequest.mockRejectedValue(error);
      expect(await saveStaffReportStatus(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
