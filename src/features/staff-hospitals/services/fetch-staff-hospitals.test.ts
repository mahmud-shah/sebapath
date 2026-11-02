import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffHospitals } from './fetch-staff-hospitals';

const fetchMock = vi.fn<typeof fetch>();

const userId = 'a8000000-0000-4000-8000-000000000001';
const otherUserId = 'a8000000-0000-4000-8000-000000000002';

const hospital = {
  hospital_id: 'a0000000-0000-4000-8000-000000000001',
  name_bn: 'ডেমো হাসপাতাল',
  name_en: 'Demo Hospital',
  is_demo: true,
  is_active: false,
};

const data = {
  user_id: userId,
  hospitals: [hospital],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

function pendingAbortableFetch() {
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
}

describe('fetchStaffHospitals', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('requests the fixed endpoint with session cookies and cache prevention', async () => {
    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'resolved',
      data,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.hospitalsPath, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
  });

  it('accepts an empty authorized hospital list', async () => {
    const emptyData = {
      user_id: userId,
      hospitals: [],
    };

    fetchMock.mockResolvedValue(jsonResponse({ data: emptyData }));

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'resolved',
      data: emptyData,
    });
  });

  it('compares UUIDs independently of letter case', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          user_id: userId.toUpperCase(),
          hospitals: [
            {
              ...hospital,
              hospital_id: hospital.hospital_id.toUpperCase(),
            },
          ],
        },
      }),
    );

    expect(await fetchStaffHospitals(userId.toUpperCase())).toEqual({
      status: 'resolved',
      data,
    });
  });

  it('rejects an invalid expected user ID before sending a request', async () => {
    expect(await fetchStaffHospitals('invalid')).toEqual({
      status: 'unavailable',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a response belonging to another user', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...data,
          user_id: otherUserId,
        },
      }),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    ['null response', null],
    ['missing envelope', data],
    ['missing caller', { data: { hospitals: [hospital] } }],
    ['invalid caller', { data: { ...data, user_id: 'invalid' } }],
    ['missing hospitals', { data: { user_id: userId } }],
    ['invalid hospital', { data: { ...data, hospitals: [{}] } }],
    ['duplicate hospitals', { data: { ...data, hospitals: [hospital, hospital] } }],
    ['unexpected envelope field', { data, extra: true }],
    ['unexpected data field', { data: { ...data, role: 'super-admin' } }],
  ])('rejects %s', async (_label, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'STAFF_ACCESS_REQUIRED', 'forbidden'],
    [503, 'STAFF_HOSPITALS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s and %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: { code },
        },
        httpStatus,
      ),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({ status });
  });

  it.each([
    [500, 'AUTHENTICATION_REQUIRED'],
    [401, 'MFA_REQUIRED'],
    [403, 'AUTHENTICATION_REQUIRED'],
    [403, 'UNKNOWN_ERROR'],
  ] as const)('rejects an unexpected HTTP %s and %s combination', async (status, code) => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: { code },
        },
        status,
      ),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it('rejects a malformed error response', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: 'MFA_REQUIRED',
        },
        403,
      ),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it('does not accept success data under another HTTP status', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data }, 201));

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it('rejects a non-JSON content type', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: {
          'Content-Type': 'text/html',
        },
      }),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data }), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
      }),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'resolved',
      data,
    });
  });

  it('handles invalid JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{invalid', {
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    );

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
  });

  it('handles network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network failure'));

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects an already-cancelled request without calling fetch', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(fetchStaffHospitals(userId, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards caller cancellation and rejects with AbortError', async () => {
    pendingAbortableFetch();

    const controller = new AbortController();
    const promise = fetchStaffHospitals(userId, controller.signal);
    const assertion = expect(promise).rejects.toMatchObject({
      name: 'AbortError',
    });

    controller.abort();

    await assertion;

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it('returns unavailable when the request times out', async () => {
    vi.useFakeTimers();
    pendingAbortableFetch();

    const promise = fetchStaffHospitals(userId);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await promise).toEqual({
      status: 'unavailable',
    });
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a late response after caller cancellation', async () => {
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const controller = new AbortController();
    const promise = fetchStaffHospitals(userId, controller.signal);
    const assertion = expect(promise).rejects.toMatchObject({
      name: 'AbortError',
    });

    controller.abort();
    complete?.(jsonResponse({ data }));

    await assertion;
  });

  it('discards a response body that finishes after the timeout', async () => {
    vi.useFakeTimers();

    let completeBody: ((value: unknown) => void) | undefined;

    const response = jsonResponse({ data });
    const jsonMock = vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );

    fetchMock.mockResolvedValue(response);

    const promise = fetchStaffHospitals(userId);

    await vi.advanceTimersByTimeAsync(0);
    expect(jsonMock).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data });

    expect(await promise).toEqual({
      status: 'unavailable',
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removes the abort listener and timeout after success', async () => {
    vi.useFakeTimers();

    const controller = new AbortController();
    const addListener = vi.spyOn(controller.signal, 'addEventListener');
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    await fetchStaffHospitals(userId, controller.signal);

    expect(addListener).toHaveBeenCalledWith('abort', expect.any(Function), {
      once: true,
    });
    expect(removeListener).toHaveBeenCalledWith('abort', addListener.mock.calls[0]?.[1]);
    expect(vi.getTimerCount()).toBe(0);

    controller.abort();

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
  });

  it('clears the timeout after a network failure', async () => {
    vi.useFakeTimers();
    fetchMock.mockRejectedValue(new TypeError('Network failure'));

    expect(await fetchStaffHospitals(userId)).toEqual({
      status: 'unavailable',
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
