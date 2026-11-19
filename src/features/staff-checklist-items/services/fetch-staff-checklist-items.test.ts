import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffChecklistItems } from './fetch-staff-checklist-items';

const fetchMock = vi.fn<typeof fetch>();

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const item = {
  item_id: '20000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  slug: 'national-id-card',
  name_bn: 'জাতীয় পরিচয়পত্র',
  name_en: 'National ID card',
  description_bn: null,
  description_en: null,
  is_active: false,
  revision: 3,
};

function listing() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    items: [{ ...item }],
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchStaffChecklistItems', () => {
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
    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${staffApiConfig.checklistItemsPath}?hospitalId=${hospitalId}`,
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
      fetchStaffChecklistItems(userId.toUpperCase(), {
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${staffApiConfig.checklistItemsPath}?hospitalId=${hospitalId}`,
    );
  });

  it('accepts an empty authorized list', async () => {
    const data = { ...listing(), items: [] };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it.each([null, undefined, {}, { hospitalId: 'invalid' }, { hospitalId, role: 'super-admin' }])(
    'rejects invalid input before fetching: %j',
    async (input) => {
      await expect(fetchStaffChecklistItems(userId, input)).resolves.toEqual({
        status: 'invalid',
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('rejects an invalid expected caller before fetching', async () => {
    await expect(fetchStaffChecklistItems('invalid', { hospitalId })).resolves.toEqual({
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
    [503, 'STAFF_CHECKLIST_ITEMS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s / %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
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

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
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

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an internally consistent response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          hospital_id: otherHospitalId,
          items: [{ ...item, hospital_id: otherHospitalId }],
        },
      }),
    );

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          hospital_id: otherHospitalId,
          items: [],
        },
      }),
    );

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects items mixed in from another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          items: [{ ...item, hospital_id: otherHospitalId }],
        },
      }),
    );

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects duplicate items', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          items: [item, item],
        },
      }),
    );

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], listing(), { data: null }])(
    'rejects malformed success responses: %j',
    async (body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));

      await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('rejects a malformed error response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'MFA_REQUIRED' }, 403));

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: listing() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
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

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('handles network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchStaffChecklistItems(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an already-cancelled request without fetching', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchStaffChecklistItems(userId, { hospitalId }, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });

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

    const pending = fetchStaffChecklistItems(userId, { hospitalId }, controller.signal);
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

    const pending = fetchStaffChecklistItems(userId, { hospitalId });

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

    const pending = fetchStaffChecklistItems(userId, { hospitalId });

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

    const pending = fetchStaffChecklistItems(userId, { hospitalId });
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

    const pending = fetchStaffChecklistItems(userId, { hospitalId }, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    complete?.(jsonResponse({ data: listing() }));

    await assertion;
  });

  it('removes the caller listener after a successful request', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    await fetchStaffChecklistItems(userId, { hospitalId }, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });
});
