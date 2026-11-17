import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { fetchStaffRooms } from './fetch-staff-rooms';

const fetchMock = vi.fn<typeof fetch>();

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const room = {
  room_id: '30000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-00000000000a',
  slug: 'sample-room',
  name_bn: 'নমুনা সংগ্রহ কক্ষ',
  name_en: 'Sample Room',
  building_name_bn: 'প্রধান ভবন',
  building_name_en: 'Main Building',
  floor_number: 0,
  floor_label_bn: 'নিচতলা',
  floor_label_en: 'Ground Floor',
  room_number: '101',
  landmark_bn: null,
  landmark_en: null,
  directions_bn: null,
  directions_en: null,
  is_active: false,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  revision: 3,
};

function listing() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    rooms: [{ ...room }],
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchStaffRooms', () => {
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
    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${staffApiConfig.roomsPath}?hospitalId=${hospitalId}`,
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
      fetchStaffRooms(userId.toUpperCase(), {
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: listing(),
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${staffApiConfig.roomsPath}?hospitalId=${hospitalId}`,
    );
  });

  it('accepts an empty authorized list', async () => {
    const data = { ...listing(), rooms: [] };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('accepts distinct rooms in the returned order', async () => {
    const data = {
      ...listing(),
      rooms: [
        room,
        { ...room, room_id: '30000000-0000-4000-8000-00000000000b', slug: 'another-room' },
      ],
    };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it.each([null, undefined, {}, { hospitalId: 'invalid' }, { hospitalId, role: 'super-admin' }])(
    'rejects invalid input before fetching: %j',
    async (input) => {
      await expect(fetchStaffRooms(userId, input)).resolves.toEqual({
        status: 'invalid',
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('rejects an invalid expected caller before fetching', async () => {
    await expect(fetchStaffRooms('invalid', { hospitalId })).resolves.toEqual({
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
    [503, 'STAFF_ROOMS_UNAVAILABLE', 'unavailable'],
  ] as const)('maps HTTP %s / %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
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

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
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

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an internally consistent response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          hospital_id: otherHospitalId,
          rooms: [{ ...room, hospital_id: otherHospitalId }],
        },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty response for another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          hospital_id: otherHospitalId,
          rooms: [],
        },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects rooms mixed in from another hospital', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          rooms: [{ ...room, hospital_id: otherHospitalId }],
        },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects duplicate room IDs', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          rooms: [room, { ...room, slug: 'another-room' }],
        },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects duplicate room slugs', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...listing(),
          rooms: [room, { ...room, room_id: '30000000-0000-4000-8000-00000000000b' }],
        },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], listing(), { data: null }])(
    'rejects malformed success responses: %j',
    async (body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));

      await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('rejects a malformed error response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'MFA_REQUIRED' }, 403));

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects non-JSON responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: listing() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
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

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('handles network failure without retrying', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchStaffRooms(userId, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects an already-cancelled request without fetching', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(fetchStaffRooms(userId, { hospitalId }, controller.signal)).rejects.toMatchObject({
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

    const pending = fetchStaffRooms(userId, { hospitalId }, controller.signal);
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

    const pending = fetchStaffRooms(userId, { hospitalId });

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

    const pending = fetchStaffRooms(userId, { hospitalId });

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

    const pending = fetchStaffRooms(userId, { hospitalId });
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

    const pending = fetchStaffRooms(userId, { hospitalId }, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    complete?.(jsonResponse({ data: listing() }));

    await assertion;
  });

  it('removes the caller listener after a successful request', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');

    await fetchStaffRooms(userId, { hospitalId }, controller.signal);

    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });
});
