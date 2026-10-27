import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffAccess } from './fetch-staff-access';

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';

const fetchMock = vi.fn<typeof fetch>();

function accessResponse(
  role: 'none' | 'super-admin' | 'hospital-admin' = 'none',
  responseUserId = userId,
) {
  return {
    user_id: responseUserId,
    role,
    hospital_ids: role === 'hospital-admin' ? [hospitalId] : [],
  };
}

describe('fetchStaffAccess', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(['none', 'super-admin', 'hospital-admin'] as const)(
    'validates the %s response and sends same-origin cookies',
    async (role) => {
      const access = accessResponse(role);
      fetchMock.mockResolvedValue(Response.json({ data: access }));

      expect(await fetchStaffAccess(userId)).toEqual({
        status: 'resolved',
        access,
      });

      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.accessPath, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: expect.any(AbortSignal),
      });
    },
  );

  it('rejects another account’s access response', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        data: accessResponse('super-admin', otherUserId),
      }),
    );

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('does not request access with an invalid expected user ID', async () => {
    expect(await fetchStaffAccess('invalid')).toEqual({ status: 'unavailable' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [503, 'STAFF_ACCESS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s with %s to %s', async (status, code, expectedStatus) => {
    fetchMock.mockResolvedValue(Response.json({ error: { code } }, { status }));

    expect(await fetchStaffAccess(userId)).toEqual({
      status: expectedStatus,
    });
  });

  it.each([
    [401, 'MFA_REQUIRED'],
    [403, 'AUTHENTICATION_REQUIRED'],
    [500, 'STAFF_ACCOUNT_UNAVAILABLE'],
  ] as const)('rejects mismatched HTTP %s and %s', async (status, code) => {
    fetchMock.mockResolvedValue(Response.json({ error: { code } }, { status }));

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it.each([
    null,
    { data: { user_id: userId, role: 'owner', hospital_ids: [] } },
    {
      data: {
        user_id: userId,
        role: 'hospital-admin',
        hospital_ids: [],
      },
    },
    { data: accessResponse(), extra: true },
  ])('rejects malformed success responses', async (body) => {
    fetchMock.mockResolvedValue(Response.json(body));

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('rejects malformed error responses', async () => {
    fetchMock.mockResolvedValue(Response.json({ message: 'Please sign in' }, { status: 401 }));

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('rejects broken JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"data":', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('does not accept an unexpected successful status', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: accessResponse() }, { status: 201 }));

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('handles network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await fetchStaffAccess(userId)).toEqual({ status: 'unavailable' });
  });

  it('does not start an already cancelled request', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(fetchStaffAccess(userId, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards cancellation and rejects a late successful response', async () => {
    const controller = new AbortController();
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = fetchStaffAccess(userId, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({
      name: 'AbortError',
    });

    const requestSignal = fetchMock.mock.calls[0]?.[1]?.signal;

    expect(requestSignal?.aborted).toBe(false);

    controller.abort();

    expect(requestSignal?.aborted).toBe(true);

    complete?.(Response.json({ data: accessResponse('super-admin') }));

    await assertion;
  });

  it('times out a pending request', async () => {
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

    const pending = fetchStaffAccess(userId);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await pending).toEqual({ status: 'unavailable' });
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears its timeout after success', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(Response.json({ data: accessResponse() }));

    await fetchStaffAccess(userId);

    expect(vi.getTimerCount()).toBe(0);
  });
});
