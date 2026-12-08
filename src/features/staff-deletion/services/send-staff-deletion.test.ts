import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffDeletionKind } from '../types/staff-deletion';
import { sendStaffDeletion } from './send-staff-deletion';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const recordId = 'a2000000-0000-4000-8000-000000000001';
const target = { hospitalId, recordId, expectedRevision: 2 };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

describe('sendStaffDeletion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: { status: 'deleted' } }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(Object.keys(staffApiConfig.deletionPaths) as StaffDeletionKind[])(
    'posts a %s deletion with session cookies and no caching',
    async (kind) => {
      const input =
        kind === 'hospital' ? { ...target, recordId: hospitalId.toUpperCase() } : target;

      expect(await sendStaffDeletion(kind, input)).toEqual({ status: 'deleted' });
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.deletionPaths[kind], {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        body: JSON.stringify(kind === 'hospital' ? { ...target, recordId: hospitalId } : target),
        signal: expect.any(AbortSignal),
      });
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it.each([
    { name: 'a missing revision', kind: 'room', input: { hospitalId, recordId } },
    { name: 'a hospital naming another record', kind: 'hospital', input: target },
  ] satisfies { name: string; kind: StaffDeletionKind; input: unknown }[])(
    'rejects $name without sending a request',
    async ({ kind, input }) => {
      expect(await sendStaffDeletion(kind, input)).toEqual({ status: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('returns what still uses the record', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { status: 'in-use', usage: { tests: 4, notices: 0 } } }),
    );

    expect(await sendStaffDeletion('room', target)).toEqual({
      status: 'in-use',
      usage: { tests: 4, notices: 0 },
    });
  });

  it.each([
    { name: 'empty usage', body: { data: { status: 'in-use', usage: {} } } },
    { name: 'an unknown status', body: { data: { status: 'archived' } } },
    { name: 'an error body', body: { error: { code: 'STAFF_RECORD_CHANGED' } } },
  ])('treats a successful response with $name as unknown', async ({ body }) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffDeletion('room', target)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    [400, 'INVALID_STAFF_DELETION', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    [404, 'STAFF_RECORD_NOT_FOUND', 'not-found'],
    [409, 'STAFF_RECORD_CHANGED', 'conflict'],
    [503, 'STAFF_DELETION_UNAVAILABLE', 'unavailable'],
    [503, 'STAFF_DELETION_OUTCOME_UNKNOWN', 'outcome-unknown'],
    [409, 'STAFF_RECORD_NOT_FOUND', 'outcome-unknown'],
    [403, 'INVALID_REQUEST_ORIGIN', 'outcome-unknown'],
    [500, 'INTERNAL', 'outcome-unknown'],
  ])('maps HTTP %s %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffDeletion('room', target)).toEqual({ status });
  });

  it('rejects a non-JSON response', async () => {
    fetchMock.mockResolvedValue(
      new Response('deleted', { status: 200, headers: { 'Content-Type': 'text/plain' } }),
    );

    expect(await sendStaffDeletion('notice', target)).toEqual({ status: 'outcome-unknown' });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await sendStaffDeletion('notice', target)).toEqual({ status: 'outcome-unknown' });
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

    const pending = sendStaffDeletion('test', target);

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

    const pending = sendStaffDeletion('test', target);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: { status: 'deleted' } }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
  });
});
