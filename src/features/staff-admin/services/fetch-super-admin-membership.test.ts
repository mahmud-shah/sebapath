import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchSuperAdminMembership } from './fetch-super-admin-membership';

const hospitalId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const query = { userId };

const membershipData = {
  user_id: userId,
  membership: {
    is_active: true,
    revision: 3,
  },
};

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });

  return { promise, resolve };
}

describe('fetchSuperAdminMembership', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('requests the exact membership using session cookies and no caching', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: membershipData }));

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'resolved',
      data: membershipData,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${staffApiConfig.superAdminPath}?userId=${userId}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: expect.any(AbortSignal),
      },
    );
  });

  it('normalizes request and response UUIDs', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...membershipData,
          user_id: userId.toUpperCase(),
        },
      }),
    );

    expect(
      await fetchSuperAdminMembership({
        userId: userId.toUpperCase(),
      }),
    ).toEqual({
      status: 'resolved',
      data: membershipData,
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${staffApiConfig.superAdminPath}?userId=${userId}`);
  });

  it.each([null, { is_active: false, revision: 0 }])(
    'preserves an absent or inactive membership: %j',
    async (membership) => {
      const data = { ...membershipData, membership };

      fetchMock.mockResolvedValue(jsonResponse({ data }));

      expect(await fetchSuperAdminMembership(query)).toEqual({
        status: 'resolved',
        data,
      });
    },
  );

  it.each([
    null,
    {},
    { hospitalId },
    { userId: null },
    { userId: 'invalid' },
    { hospitalId, userId },
    { ...query, role: 'super-admin' },
  ])('rejects invalid input without sending a request: %j', async (input) => {
    expect(await fetchSuperAdminMembership(input)).toEqual({
      status: 'invalid',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { ...membershipData, hospital_id: hospitalId },
    { ...membershipData, user_id: otherId },
    { user_id: userId },
    { ...membershipData, membership: {} },
    {
      ...membershipData,
      membership: { is_active: 'true', revision: 3 },
    },
    {
      ...membershipData,
      membership: { is_active: true, revision: -1 },
    },
    {
      ...membershipData,
      membership: { is_active: true, revision: 0.5 },
    },
    {
      ...membershipData,
      membership: { is_active: true, revision: Number.MAX_SAFE_INTEGER + 1 },
    },
    { ...membershipData, unexpected: true },
  ])('rejects mismatched or malformed membership data: %j', async (data) => {
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, { data: null }, { data: membershipData, unexpected: true }])(
    'rejects malformed success envelopes: %j',
    async (body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));

      expect(await fetchSuperAdminMembership(query)).toEqual({
        status: 'unavailable',
      });
    },
  );

  it.each([
    [400, 'INVALID_MEMBERSHIP_QUERY', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    [404, 'HOSPITAL_NOT_FOUND', 'unavailable'],
    [503, 'MEMBERSHIP_LOOKUP_UNAVAILABLE', 'unavailable'],
    [500, 'INTERNAL_ERROR', 'unavailable'],
    [401, 'MFA_REQUIRED', 'unavailable'],
    [403, 'AUTHENTICATION_REQUIRED', 'unavailable'],
    [404, 'SUPER_ADMIN_REQUIRED', 'unavailable'],
    [200, 'SUPER_ADMIN_REQUIRED', 'unavailable'],
  ] as const)('maps HTTP %i with %s to %s', async (httpStatus, code, expectedStatus) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: expectedStatus,
    });
  });

  it('rejects a success body received with an unexpected HTTP status', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: membershipData }, 201));

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an error envelope containing unexpected fields', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 'SUPER_ADMIN_REQUIRED',
            detail: 'Internal information',
          },
        },
        403,
      ),
    );

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'unavailable',
    });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'unavailable',
    });
  });

  it('handles invalid JSON without exposing the parser error', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'unavailable',
    });
  });

  it('handles network failure without reporting an absent membership', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network failure'));

    expect(await fetchSuperAdminMembership(query)).toEqual({
      status: 'unavailable',
    });
  });

  it('does not send a request when already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(fetchSuperAdminMembership(query, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards cancellation and rejects a late response', async () => {
    const controller = new AbortController();
    const pending = deferred<Response>();

    fetchMock.mockReturnValue(pending.promise);

    const result = fetchSuperAdminMembership(query, controller.signal);
    const assertion = expect(result).rejects.toMatchObject({
      name: 'AbortError',
    });

    const requestSignal = fetchMock.mock.calls[0]?.[1]?.signal;

    expect(requestSignal?.aborted).toBe(false);

    controller.abort();

    expect(requestSignal?.aborted).toBe(true);

    pending.resolve(jsonResponse({ data: membershipData }));

    await assertion;
  });

  it('discards a body that finishes after cancellation', async () => {
    const controller = new AbortController();
    const pendingBody = deferred<unknown>();
    const response = jsonResponse({});

    const jsonMock = vi.spyOn(response, 'json').mockReturnValue(pendingBody.promise);
    fetchMock.mockResolvedValue(response);

    const result = fetchSuperAdminMembership(query, controller.signal);
    const assertion = expect(result).rejects.toMatchObject({
      name: 'AbortError',
    });

    await Promise.resolve();

    expect(jsonMock).toHaveBeenCalledOnce();

    controller.abort();
    pendingBody.resolve({ data: membershipData });

    await assertion;
  });

  it('aborts a timed-out request and reports it as unavailable', async () => {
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

    const result = fetchSuperAdminMembership(query);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await result).toEqual({ status: 'unavailable' });
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('discards a body that finishes after the timeout', async () => {
    vi.useFakeTimers();

    const pendingBody = deferred<unknown>();
    const response = jsonResponse({});

    vi.spyOn(response, 'json').mockReturnValue(pendingBody.promise);
    fetchMock.mockResolvedValue(response);

    const result = fetchSuperAdminMembership(query);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);

    pendingBody.resolve({ data: membershipData });

    expect(await result).toEqual({ status: 'unavailable' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up the timer and external abort listener after success', async () => {
    vi.useFakeTimers();

    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    fetchMock.mockResolvedValue(jsonResponse({ data: membershipData }));

    await fetchSuperAdminMembership(query, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);

    controller.abort();

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
  });
});
