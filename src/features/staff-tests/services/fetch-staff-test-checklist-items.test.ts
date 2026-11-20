import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffTestChecklistItems } from './fetch-staff-test-checklist-items';

const fetchMock = vi.fn<typeof fetch>();

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const testId = '40000000-0000-4000-8000-00000000000a';
const otherTestId = '40000000-0000-4000-8000-00000000000b';
const query = { hospitalId, testId };
const url = `${staffApiConfig.testChecklistItemsPath}?hospitalId=${hospitalId}&testId=${testId}`;

const items = [
  {
    item_id: '60000000-0000-4000-8000-00000000000a',
    slug: 'national-id-card',
    name_bn: 'জাতীয় পরিচয়পত্র',
    name_en: 'National ID card',
    is_active: true,
    linked: true,
  },
  {
    item_id: '60000000-0000-4000-8000-00000000000b',
    slug: 'payment-slip',
    name_bn: 'টাকা জমার রসিদ',
    name_en: 'Payment slip',
    is_active: false,
    linked: false,
  },
];

function listing() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    test_id: testId,
    items: items.map((item) => ({ ...item })),
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchStaffTestChecklistItems', () => {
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

  it('requests the items with session cookies and cache prevention', async () => {
    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });

    expect(vi.getTimerCount()).toBe(0);
  });

  it('normalizes caller, hospital and test UUIDs', async () => {
    await expect(
      fetchStaffTestChecklistItems(userId.toUpperCase(), {
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(url);
  });

  it('accepts a hospital without checklist items', async () => {
    const data = { ...listing(), items: [] };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it.each([
    null,
    undefined,
    {},
    { hospitalId },
    { hospitalId, testId: 'invalid' },
    { ...query, role: 'super-admin' },
  ])('rejects invalid input before fetching: %j', async (input) => {
    await expect(fetchStaffTestChecklistItems(userId, input)).resolves.toEqual({
      status: 'invalid',
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an invalid expected caller before fetching', async () => {
    await expect(fetchStaffTestChecklistItems('invalid', query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'INVALID_TEST_CHECKLIST_ITEMS_QUERY', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'TEST_NOT_FOUND', 'test-not-found'],
    [503, 'STAFF_TEST_CHECKLIST_ITEMS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s / %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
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

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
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

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    { name: 'another hospital', patch: { hospital_id: otherHospitalId } },
    { name: 'another test', patch: { test_id: otherTestId } },
    {
      name: 'a repeated item ID',
      patch: { items: [items[0], { ...items[1], item_id: items[0]?.item_id }] },
    },
    { name: 'a non-boolean link state', patch: { items: [{ ...items[0], linked: 1 }] } },
  ])('rejects a response with $name', async ({ patch }) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...listing(), ...patch } }));

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], listing(), { data: null }])(
    'rejects malformed success responses: %j',
    async (body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));

      await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('rejects a malformed error response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'MFA_REQUIRED' }, 403));

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: listing() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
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

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('handles network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchStaffTestChecklistItems(userId, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an already-cancelled request without fetching', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchStaffTestChecklistItems(userId, query, controller.signal),
    ).rejects.toMatchObject({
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

    const pending = fetchStaffTestChecklistItems(userId, query, controller.signal);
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

    const pending = fetchStaffTestChecklistItems(userId, query);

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

    const pending = fetchStaffTestChecklistItems(userId, query);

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

    const pending = fetchStaffTestChecklistItems(userId, query);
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

    const pending = fetchStaffTestChecklistItems(userId, query, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    complete?.(jsonResponse({ data: listing() }));

    await assertion;
  });

  it('removes the caller listener after a successful request', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    await fetchStaffTestChecklistItems(userId, query, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });
});
