import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffTests } from './fetch-staff-tests';

const fetchMock = vi.fn<typeof fetch>();

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const test = {
  test_id: '40000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-00000000000a',
  room_id: '30000000-0000-4000-8000-00000000000a',
  payment_room_id: null,
  slug: 'blood-test',
  name_bn: 'রক্ত পরীক্ষা',
  name_en: 'Blood Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  is_active: false,
  revision: 3,
};

function listing() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    tests: [{ ...test }],
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchStaffTests', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValue(jsonResponse({ data: listing() }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('requests the listing with session cookies and cache prevention', async () => {
    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${staffApiConfig.testsPath}?hospitalId=${hospitalId}`,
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

  it('normalizes caller and hospital UUIDs', async () => {
    await expect(
      fetchStaffTests(userId.toUpperCase(), {
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${staffApiConfig.testsPath}?hospitalId=${hospitalId}`,
    );
  });

  it('accepts an empty authorized list', async () => {
    const data = { ...listing(), tests: [] };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('accepts distinct tests in the returned order', async () => {
    const data = {
      ...listing(),
      tests: [
        test,
        { ...test, test_id: '40000000-0000-4000-8000-00000000000b', slug: 'urine-test' },
      ],
    };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it.each([null, undefined, {}, { hospitalId: 'invalid' }, { hospitalId, role: 'super-admin' }])(
    'rejects invalid input before fetching: %j',
    async (input) => {
      await expect(fetchStaffTests(userId, input)).resolves.toEqual({
        status: 'invalid',
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('rejects an invalid expected caller before fetching', async () => {
    await expect(fetchStaffTests('invalid', { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'INVALID_HOSPITAL_ID', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [503, 'STAFF_TESTS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s / %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status,
    });
  });

  it.each([
    [500, 'MFA_REQUIRED'],
    [401, 'HOSPITAL_ACCESS_REQUIRED'],
    [403, 'AUTHENTICATION_REQUIRED'],
    [404, 'UNKNOWN_ERROR'],
  ])('rejects unexpected HTTP and error combinations: %s / %s', async (status, code) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects another caller’s response', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          user_id: '98000000-0000-4000-8000-00000000000b',
        },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an internally consistent response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          hospital_id: otherHospitalId,
          tests: [{ ...test, hospital_id: otherHospitalId }],
        },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          hospital_id: otherHospitalId,
          tests: [],
        },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects tests mixed in from another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          tests: [{ ...test, hospital_id: otherHospitalId }],
        },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects duplicate test IDs', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          tests: [test, { ...test, slug: 'urine-test' }],
        },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects duplicate test slugs', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          tests: [test, { ...test, test_id: '40000000-0000-4000-8000-00000000000b' }],
        },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], listing(), { data: null }])(
    'rejects malformed success responses: %j',
    async (body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));

      await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('rejects a malformed error response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'MFA_REQUIRED' }, 403));

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: listing() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });
  });

  it('handles invalid JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('handles network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchStaffTests(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an already-cancelled request without fetching', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(fetchStaffTests(userId, { hospitalId }, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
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

    const pending = fetchStaffTests(userId, { hospitalId }, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();

    await assertion;

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns unavailable when the request times out', async () => {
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

    const pending = fetchStaffTests(userId, { hospitalId });

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    await expect(pending).resolves.toEqual({ status: 'unavailable' });

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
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

    const pending = fetchStaffTests(userId, { hospitalId });

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    complete?.(jsonResponse({ data: listing() }));

    await expect(pending).resolves.toEqual({ status: 'unavailable' });
  });

  it('ignores a response body completing after timeout', async () => {
    let completeBody: ((value: unknown) => void) | undefined;
    const response = jsonResponse({ data: listing() });

    const readBody = vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );

    fetchMock.mockResolvedValue(response);

    const pending = fetchStaffTests(userId, { hospitalId });
    await Promise.resolve();

    expect(readBody).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    completeBody?.({ data: listing() });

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

    const pending = fetchStaffTests(userId, { hospitalId }, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    complete?.(jsonResponse({ data: listing() }));

    await assertion;
  });

  it('removes the caller listener after a successful request', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    await fetchStaffTests(userId, { hospitalId }, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });
});
