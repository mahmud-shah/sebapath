import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { sendStaffReportStatus } from './send-staff-report-status';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const reportId = '30000000-0000-4000-8000-00000000000a';

const change = { hospitalId, reportId, status: 'closed', expectedRevision: 4 };

const saved = { report_id: reportId, hospital_id: hospitalId, status: 'closed', revision: 5 };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffReportStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: saved }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { name: 'nothing', input: null },
    { name: 'a null revision', input: { ...change, expectedRevision: null } },
    { name: 'an unknown status', input: { ...change, status: 'open' } },
  ])('rejects $name without sending a request', async ({ input }) => {
    expect(await sendStaffReportStatus(input)).toEqual({ status: 'invalid' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(
      await sendStaffReportStatus({
        ...change,
        hospitalId: hospitalId.toUpperCase(),
        reportId: reportId.toUpperCase(),
      }),
    ).toEqual({ status: 'saved', data: saved });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.brokerReportsPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(change),
      signal: expect.any(AbortSignal),
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([4, 5])('accepts an unchanged or incremented revision: %s', async (revision) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...saved, revision } }));

    expect(await sendStaffReportStatus(change)).toEqual({
      status: 'saved',
      data: { ...saved, revision },
    });
  });

  it.each([
    [400, 'INVALID_REPORT_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'REPORT_CHANGE_CONFLICT', 'conflict'],
    [404, 'REPORT_NOT_FOUND', 'report-not-found'],
    [422, 'REPORT_REVISION_LIMIT', 'revision-limit'],
    [503, 'REPORT_CHANGE_UNAVAILABLE', 'unavailable'],
    [503, 'REPORT_CHANGE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffReportStatus(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: saved, extra: true },
    { data: { ...saved, extra: true } },
    { data: { ...saved, hospital_id: '10000000-0000-4000-8000-000000000002' } },
    { data: { ...saved, report_id: '30000000-0000-4000-8000-000000000002' } },
    { data: { ...saved, status: 'reviewed' } },
    { data: { ...saved, revision: 3 } },
    { data: { ...saved, revision: 6 } },
    { data: { ...saved, revision: '5' } },
  ])('rejects malformed or mismatched success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffReportStatus(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [404, { error: { code: 'REPORT_CHANGE_CONFLICT' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected field' } }],
    [503, {}],
    [201, { data: saved }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffReportStatus(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects a non-JSON response', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Unavailable</html>', {
        status: 503,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    expect(await sendStaffReportStatus(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects malformed JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffReportStatus(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: saved }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffReportStatus(change)).toEqual({ status: 'saved', data: saved });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffReportStatus(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts a timed-out request without retrying', async () => {
    let signal: AbortSignal | null | undefined;

    fetchMock.mockImplementation(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          signal = options?.signal;
          signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );

    const pending = sendStaffReportStatus(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response that arrives after the timeout', async () => {
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = sendStaffReportStatus(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: saved }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body that finishes after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: saved });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffReportStatus(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: saved });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });
});
