import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { sendSuperAdminChange } from './send-super-admin-change';

const change = {
  userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  isActive: true,
  expectedRevision: null,
};

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

describe('sendSuperAdminChange', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('submits a validated grant with session cookies', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { revision: 0 } }));

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'saved',
      revision: 0,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.superAdminPath, {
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
  });

  it('submits revocation with the inspected membership revision', async () => {
    const revocation = {
      ...change,
      isActive: false,
      expectedRevision: 3,
    };

    fetchMock.mockResolvedValue(jsonResponse({ data: { revision: 4 } }));

    expect(await sendSuperAdminChange(revocation)).toEqual({
      status: 'saved',
      revision: 4,
    });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify(revocation));
  });

  it.each([
    null,
    {},
    { ...change, userId: 'invalid' },
    { ...change, expectedRevision: -1 },
    { ...change, isActive: false },
    { ...change, actorUserId: change.userId },
    { ...change, hospitalId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
  ])('rejects invalid input before submission: %j', async (input) => {
    expect(await sendSuperAdminChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [0, 0],
    [0, 1],
    [3, 3],
    [3, 4],
    [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  ])('accepts revision %i returning %i', async (expectedRevision, revision) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { revision } }));

    expect(await sendSuperAdminChange({ ...change, expectedRevision })).toEqual({
      status: 'saved',
      revision,
    });
  });

  it.each([
    [null, 1],
    [3, 2],
    [3, 5],
    [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1],
  ])(
    'treats unexpected revision %j returning %j as uncertain',
    async (expectedRevision, revision) => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { revision } }));

      expect(await sendSuperAdminChange({ ...change, expectedRevision })).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it.each([
    null,
    {},
    { data: null },
    { data: { revision: '0' } },
    { data: { revision: -1 } },
    { data: { revision: 0.5 } },
    { data: { revision: 0, unexpected: true } },
    { data: { revision: 0 }, unexpected: true },
  ])('treats malformed success data as uncertain: %j', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it.each([
    [400, 'INVALID_ROLE_CHANGE', 'invalid'],
    [400, 'INVALID_JSON', 'invalid'],
    [413, 'BODY_TOO_LARGE', 'invalid'],
    [415, 'UNSUPPORTED_MEDIA_TYPE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    [403, 'INVALID_REQUEST_ORIGIN', 'forbidden'],
    [409, 'ROLE_CHANGE_CONFLICT', 'conflict'],
    [409, 'LAST_SUPER_ADMIN', 'last-super-admin'],
    [404, 'SUPER_ADMIN_NOT_FOUND', 'membership-not-found'],
    [404, 'AUTH_USER_NOT_FOUND', 'user-not-found'],
    [404, 'HOSPITAL_ADMIN_NOT_FOUND', 'outcome-unknown'],
    [404, 'LAST_SUPER_ADMIN', 'outcome-unknown'],
    [409, 'SUPER_ADMIN_NOT_FOUND', 'outcome-unknown'],
    [422, 'AUTH_USER_NOT_FOUND', 'outcome-unknown'],
    [503, 'ROLE_CHANGE_UNAVAILABLE', 'unavailable'],
    [503, 'ROLE_CHANGE_OUTCOME_UNKNOWN', 'outcome-unknown'],
    [500, 'INTERNAL_ERROR', 'outcome-unknown'],
    [401, 'SUPER_ADMIN_REQUIRED', 'outcome-unknown'],
    [403, 'ROLE_CHANGE_CONFLICT', 'outcome-unknown'],
    [200, 'ROLE_CHANGE_CONFLICT', 'outcome-unknown'],
  ] as const)('maps HTTP %i and %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendSuperAdminChange(change)).toEqual({ status });
  });

  it('rejects a success envelope with an unexpected HTTP status', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { revision: 0 } }, 201));

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects malformed error envelopes', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: 'SUPER_ADMIN_REQUIRED', detail: 'Internal detail' } }, 403),
    );

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('treats non-JSON responses as uncertain', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Error</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('treats unreadable JSON as uncertain', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network failure'));

    expect(await sendSuperAdminChange(change)).toEqual({
      status: 'outcome-unknown',
    });

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not submit when already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(sendSuperAdminChange(change, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports cancellation after submission as an unknown outcome', async () => {
    const controller = new AbortController();
    let complete!: (response: Response) => void;

    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        complete = resolve;
      }),
    );

    const result = sendSuperAdminChange(change, controller.signal);

    controller.abort();

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);

    complete(jsonResponse({ data: { revision: 0 } }));

    expect(await result).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('reports request timeout as uncertain without retrying', async () => {
    vi.useFakeTimers();

    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );

    const result = sendSuperAdminChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await result).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body that completes after timeout', async () => {
    vi.useFakeTimers();

    let complete!: (body: unknown) => void;
    const body = new Promise<unknown>((resolve) => {
      complete = resolve;
    });
    const response = jsonResponse({});

    vi.spyOn(response, 'json').mockReturnValue(body);
    fetchMock.mockResolvedValue(response);

    const result = sendSuperAdminChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    complete({ data: { revision: 0 } });

    expect(await result).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up the timeout and cancellation listener', async () => {
    vi.useFakeTimers();

    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    fetchMock.mockResolvedValue(jsonResponse({ data: { revision: 0 } }));

    await sendSuperAdminChange(change, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);

    controller.abort();

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
  });
});
