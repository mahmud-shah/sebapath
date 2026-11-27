import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { sendStaffUserLookup } from './send-staff-user-lookup';

const fetchMock = vi.fn<typeof fetch>();
const foundId = '98000000-0000-4000-8000-00000000000b';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffUserLookup', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { email: 'admin@example.com', user_id: foundId } }),
    );
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('posts the normalized email in the body, never in the address', async () => {
    await expect(sendStaffUserLookup({ email: ' Admin@Example.com ' })).resolves.toEqual({
      status: 'resolved',
      data: { email: 'admin@example.com', user_id: foundId },
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.staffUserLookupPath, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify({ email: 'admin@example.com' }),
      signal: expect.any(AbortSignal),
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain('admin');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns a missing account as a resolved null user', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { email: 'admin@example.com', user_id: null } }),
    );

    await expect(sendStaffUserLookup({ email: 'admin@example.com' })).resolves.toEqual({
      status: 'resolved',
      data: { email: 'admin@example.com', user_id: null },
    });
  });

  it.each([null, {}, { email: 'no-at' }, { email: 'a@b.c', role: 'super-admin' }])(
    'rejects invalid input %j without sending',
    async (input) => {
      await expect(sendStaffUserLookup(input)).resolves.toEqual({ status: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it.each([
    [400, 'INVALID_EMAIL', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    [409, 'STAFF_EMAIL_AMBIGUOUS', 'ambiguous'],
    [503, 'STAFF_USER_LOOKUP_UNAVAILABLE', 'unavailable'],
    [403, 'INVALID_REQUEST_ORIGIN', 'unavailable'],
    [400, 'STAFF_EMAIL_AMBIGUOUS', 'unavailable'],
    [409, 'INVALID_EMAIL', 'unavailable'],
    [500, 'MFA_REQUIRED', 'unavailable'],
  ] as const)('maps HTTP %s with %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    await expect(sendStaffUserLookup({ email: 'admin@example.com' })).resolves.toEqual({
      status,
    });
  });

  it.each([
    { data: { email: 'other@example.com', user_id: foundId } },
    { data: { email: 'admin@example.com', user_id: 'x' } },
    { data: { email: 'admin@example.com' } },
    { data: { email: 'admin@example.com', user_id: foundId }, extra: true },
    { error: 'MFA_REQUIRED' },
    null,
  ])('rejects a malformed or mismatched body %j', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    await expect(sendStaffUserLookup({ email: 'admin@example.com' })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects a non-JSON response', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', { headers: { 'Content-Type': 'text/html' } }),
    );

    await expect(sendStaffUserLookup({ email: 'admin@example.com' })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('handles a network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(sendStaffUserLookup({ email: 'admin@example.com' })).resolves.toEqual({
      status: 'unavailable',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('times out an unanswered request', async () => {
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

    const pending = sendStaffUserLookup({ email: 'admin@example.com' });
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    await expect(pending).resolves.toEqual({ status: 'unavailable' });
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it('ignores a response that arrives after the timeout', async () => {
    let complete: ((value: Response) => void) | undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = sendStaffUserLookup({ email: 'admin@example.com' });
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: { email: 'admin@example.com', user_id: foundId } }));

    await expect(pending).resolves.toEqual({ status: 'unavailable' });
  });

  it('ignores a body that finishes after the timeout', async () => {
    let completeBody: ((value: unknown) => void) | undefined;
    const response = jsonResponse({ data: { email: 'admin@example.com', user_id: foundId } });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffUserLookup({ email: 'admin@example.com' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: { email: 'admin@example.com', user_id: foundId } });

    await expect(pending).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects an already cancelled request without sending', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      sendStaffUserLookup({ email: 'admin@example.com' }, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards caller cancellation and removes its listener', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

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

    const pending = sendStaffUserLookup({ email: 'admin@example.com' }, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    await assertion;

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });
});
