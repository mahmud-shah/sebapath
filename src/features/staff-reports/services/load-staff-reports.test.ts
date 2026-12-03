import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { staffApiConfig } from '@/shared/config/staff-api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadStaffReports } from './load-staff-reports';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';
const reportId = '30000000-0000-4000-8000-00000000000a';
const olderReportId = '30000000-0000-4000-8000-00000000000b';

const report = {
  report_id: reportId,
  room_id: null,
  room_name_bn: null,
  room_name_en: null,
  room_number: null,
  place: null,
  category: 'broker_solicitation',
  status: 'new',
  created_at: '2026-11-27T04:15:00.123456+00:00',
  revision: 0,
};

const query = { hospitalId, status: 'new', before: null } as const;

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    reports: [{ ...report }],
    has_more: false,
    counts: { new: 1, reviewed: 2, closed: 3 },
  };
}

type UserResult = {
  data: { user: { id: string; is_anonymous: boolean } | null };
  error: { name: string } | null;
};

type RpcResult = {
  data: unknown;
  error: { code: string; message: string } | null;
};

const getUser = vi.fn<() => Promise<UserResult>>();
const abortSignal = vi.fn<(signal: AbortSignal) => Promise<RpcResult>>();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

describe('loadStaffReports', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });

    abortSignal.mockResolvedValue({ data: response(), error: null });
    rpc.mockReturnValue({ abortSignal });

    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it('returns a validated first page', async () => {
    await expect(loadStaffReports(cookies, query)).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_broker_reports', {
      p_hospital_id: hospitalId,
      p_status: 'new',
      p_before_created_at: null,
      p_before_report_id: null,
      p_limit: staffApiConfig.brokerReportPageSize,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('passes the cursor and normalized IDs', async () => {
    const before = { createdAt: '2026-11-27T11:00:00.5+06:00', reportId: reportId.toUpperCase() };

    abortSignal.mockResolvedValue({
      data: { ...response(), reports: [{ ...report, report_id: olderReportId }] },
      error: null,
    });

    await expect(
      loadStaffReports(cookies, { hospitalId: hospitalId.toUpperCase(), status: 'new', before }),
    ).resolves.toMatchObject({ status: 'resolved' });

    expect(rpc).toHaveBeenCalledWith('get_staff_broker_reports', {
      p_hospital_id: hospitalId,
      p_status: 'new',
      p_before_created_at: before.createdAt,
      p_before_report_id: reportId,
      p_limit: staffApiConfig.brokerReportPageSize,
    });
  });

  it('uses the configured database timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    try {
      await loadStaffReports(cookies, query);

      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    } finally {
      timeout.mockRestore();
    }
  });

  it('compares caller UUIDs without case differences', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: userId.toUpperCase(), is_anonymous: false } },
      error: null,
    });

    await expect(loadStaffReports(cookies, query)).resolves.toMatchObject({ status: 'resolved' });
  });

  it.each([
    { name: 'nothing', input: null },
    { name: 'an empty object', input: {} },
    { name: 'an invalid hospital', input: { ...query, hospitalId: 'invalid' } },
    { name: 'no status', input: { hospitalId, before: null } },
    { name: 'an unknown status', input: { ...query, status: 'open' } },
    { name: 'a half cursor', input: { ...query, before: { reportId } } },
    { name: 'an extra field', input: { ...query, limit: 100 } },
  ])('rejects $name before creating a client', async ({ input }) => {
    await expect(loadStaffReports(cookies, input)).resolves.toEqual({ status: 'invalid' });

    expect(createClient).not.toHaveBeenCalled();
  });

  it('handles a missing session', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'signed-out' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles other authentication errors', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a missing user', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'signed-out' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects an anonymous user', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: true } },
      error: null,
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'signed-out' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_HOSPITAL_ID', 'invalid'],
    ['22023', 'INVALID_REPORT_QUERY', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  ] as const)('maps %s / %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({ data: null, error: { code, message } });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status });
  });

  it.each([
    ['XX000', 'MFA_REQUIRED'],
    ['42501', 'HOSPITAL_NOT_FOUND'],
    ['22023', 'HOSPITAL_ACCESS_REQUIRED'],
    ['42501', 'INVALID_REPORT_QUERY'],
    ['57014', 'canceling statement due to statement timeout'],
  ])('does not misclassify an unexpected error: %s / %s', async (code, message) => {
    abortSignal.mockResolvedValue({ data: null, error: { code, message } });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('prioritizes a database error over accompanying data', async () => {
    abortSignal.mockResolvedValue({
      data: response(),
      error: { code: '42501', message: 'HOSPITAL_ACCESS_REQUIRED' },
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'forbidden' });
  });

  it('accepts an empty page', async () => {
    const data = { ...response(), reports: [], counts: { new: 0, reviewed: 0, closed: 0 } };

    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'resolved', data });
  });

  it('rejects a response belonging to another caller', async () => {
    abortSignal.mockResolvedValue({
      data: { ...response(), user_id: '98000000-0000-4000-8000-00000000000b' },
      error: null,
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects a response for another hospital', async () => {
    abortSignal.mockResolvedValue({
      data: { ...response(), hospital_id: otherHospitalId },
      error: null,
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects reports with another status', async () => {
    abortSignal.mockResolvedValue({
      data: { ...response(), reports: [{ ...report, status: 'closed' }] },
      error: null,
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects a report at or after the cursor', async () => {
    await expect(
      loadStaffReports(cookies, {
        ...query,
        before: { createdAt: report.created_at, reportId },
      }),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects a short page that claims more reports', async () => {
    abortSignal.mockResolvedValue({ data: { ...response(), has_more: true }, error: null });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it.each([null, {}, [], 'invalid', { data: response() }])(
    'rejects malformed database data: %j',
    async (data) => {
      abortSignal.mockResolvedValue({ data, error: null });

      await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
    },
  );

  it('handles client initialization failure', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('handles a rejected user verification request', async () => {
    getUser.mockRejectedValue(new Error('Authentication request failed'));

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected database request without retrying', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request timed out', 'TimeoutError'));

    await expect(loadStaffReports(cookies, query)).resolves.toEqual({ status: 'unavailable' });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
