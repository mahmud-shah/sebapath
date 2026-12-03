import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffReports } from './fetch-staff-reports';

const fetchMock = vi.fn<typeof fetch>();

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';
const reportId = '30000000-0000-4000-8000-00000000000a';
const cursorId = '30000000-0000-4000-8000-00000000000f';

const report = {
  report_id: reportId,
  room_id: '40000000-0000-4000-8000-00000000000a',
  room_name_bn: 'এক্স-রে কক্ষ',
  room_name_en: 'X-ray room',
  room_number: '101',
  place: null,
  category: 'unofficial_payment',
  status: 'reviewed',
  created_at: '2026-11-27T04:15:00.123456+00:00',
  revision: 1,
};

const query = { hospitalId, status: 'reviewed', before: null } as const;

function page() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    reports: [{ ...report }],
    has_more: false,
    counts: { new: 0, reviewed: 1, closed: 0 },
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function pendingFetch() {
  fetchMock.mockImplementation(
    (_input, options) =>
      new Promise<Response>((_resolve, reject) => {
        options?.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('Aborted', 'AbortError')),
          { once: true },
        );
      }),
  );
}

describe('fetchStaffReports', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValue(jsonResponse({ data: page() }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('requests the first page with session cookies and cache prevention', async () => {
    await expect(fetchStaffReports(userId, query)).resolves.toEqual({
      status: 'resolved',
      data: page(),
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${staffApiConfig.brokerReportsPath}?hospitalId=${hospitalId}&status=reviewed`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: expect.any(AbortSignal),
      },
    );

    expect(vi.getTimerCount()).toBe(0);
  });

  it('sends an encoded cursor with normalized IDs', async () => {
    const createdAt = '2026-11-27T11:00:00.5+06:00';

    await expect(
      fetchStaffReports(userId.toUpperCase(), {
        hospitalId: hospitalId.toUpperCase(),
        status: 'reviewed',
        before: { createdAt, reportId: cursorId.toUpperCase() },
      }),
    ).resolves.toMatchObject({ status: 'resolved' });

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'https://example.invalid');

    expect(url.pathname).toBe(staffApiConfig.brokerReportsPath);
    expect([...url.searchParams.entries()]).toEqual([
      ['hospitalId', hospitalId],
      ['status', 'reviewed'],
      ['beforeCreatedAt', createdAt],
      ['beforeReportId', cursorId],
    ]);
  });

  it.each([
    { name: 'nothing', input: null },
    { name: 'an invalid hospital', input: { ...query, hospitalId: 'invalid' } },
    { name: 'no status', input: { hospitalId, before: null } },
    { name: 'a half cursor', input: { ...query, before: { reportId } } },
    { name: 'an extra field', input: { ...query, role: 'super-admin' } },
  ])('rejects $name before fetching', async ({ input }) => {
    await expect(fetchStaffReports(userId, input)).resolves.toEqual({ status: 'invalid' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an invalid expected caller before fetching', async () => {
    await expect(fetchStaffReports('invalid', query)).resolves.toEqual({ status: 'unavailable' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'INVALID_REPORT_QUERY', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [503, 'STAFF_REPORTS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s / %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status });
  });

  it.each([
    [500, 'MFA_REQUIRED'],
    [401, 'HOSPITAL_ACCESS_REQUIRED'],
    [403, 'AUTHENTICATION_REQUIRED'],
    [400, 'INVALID_HOSPITAL_ID'],
    [404, 'UNKNOWN_ERROR'],
  ])('rejects unexpected HTTP and error combinations: %s / %s', async (status, code) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects another caller’s response', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { ...page(), user_id: '98000000-0000-4000-8000-00000000000b' } }),
    );

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects a response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { ...page(), hospital_id: otherHospitalId } }),
    );

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects a page that does not match the requested status', async () => {
    await expect(fetchStaffReports(userId, { ...query, status: 'new' })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects a page that does not follow the cursor', async () => {
    await expect(
      fetchStaffReports(userId, {
        ...query,
        before: { createdAt: '2026-11-27T04:15:00+00:00', reportId: cursorId },
      }),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it.each([null, {}, [], page(), { data: null }])(
    'rejects malformed success responses: %j',
    async (body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));

      await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
    },
  );

  it('rejects a malformed error response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'MFA_REQUIRED' }, 403));

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', { headers: { 'Content-Type': 'text/html' } }),
    );

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: page() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({
      status: 'resolved',
      data: page(),
    });
  });

  it('handles invalid JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });
  });

  it('handles network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchStaffReports(userId, query)).resolves.toEqual({ status: 'unavailable' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an already-cancelled request without fetching', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(fetchStaffReports(userId, query, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('forwards caller cancellation and removes its listener', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    pendingFetch();

    const pending = fetchStaffReports(userId, query, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();

    await assertion;

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns unavailable when the request times out', async () => {
    pendingFetch();

    const pending = fetchStaffReports(userId, query);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    await expect(pending).resolves.toEqual({ status: 'unavailable' });

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores response headers arriving after timeout', async () => {
    let complete: ((value: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = fetchStaffReports(userId, query);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    complete?.(jsonResponse({ data: page() }));

    await expect(pending).resolves.toEqual({ status: 'unavailable' });
  });

  it('ignores a response body completing after timeout', async () => {
    let completeBody: ((value: unknown) => void) | undefined;
    const response = jsonResponse({ data: page() });

    const readBody = vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );

    fetchMock.mockResolvedValue(response);

    const pending = fetchStaffReports(userId, query);
    await Promise.resolve();

    expect(readBody).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    completeBody?.({ data: page() });

    await expect(pending).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects a late successful response after caller cancellation', async () => {
    const controller = new AbortController();
    let complete: ((value: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = fetchStaffReports(userId, query, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    complete?.(jsonResponse({ data: page() }));

    await assertion;
  });

  it('removes the caller listener after a successful request', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    await fetchStaffReports(userId, query, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });
});
