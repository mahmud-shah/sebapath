import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffRoom, StaffRoomChange } from '../types/staff-room';
import { sendStaffRoomChange } from './send-staff-room-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const roomId = 'a3000000-0000-4000-8000-000000000001';
const departmentId = 'a2000000-0000-4000-8000-000000000001';

const change: StaffRoomChange = {
  hospitalId,
  roomId: null,
  departmentId: null,
  slug: 'sample-room',
  nameBn: 'নমুনা সংগ্রহ কক্ষ',
  nameEn: 'Sample Room',
  buildingNameBn: 'প্রধান ভবন',
  buildingNameEn: 'Main Building',
  floorNumber: 0,
  floorLabelBn: 'নিচতলা',
  floorLabelEn: 'Ground Floor',
  roomNumber: '101',
  landmarkBn: null,
  landmarkEn: null,
  directionsBn: null,
  directionsEn: null,
  isActive: true,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  expectedRevision: null,
};

const room: StaffRoom = {
  room_id: roomId,
  hospital_id: hospitalId,
  department_id: null,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  building_name_bn: change.buildingNameBn,
  building_name_en: change.buildingNameEn,
  floor_number: change.floorNumber,
  floor_label_bn: change.floorLabelBn,
  floor_label_en: change.floorLabelEn,
  room_number: change.roomNumber,
  landmark_bn: null,
  landmark_en: null,
  directions_bn: null,
  directions_en: null,
  is_active: true,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  revision: 0,
};

const detailedChange: StaffRoomChange = {
  ...change,
  departmentId,
  landmarkBn: 'প্রবেশদ্বারের পাশে',
  landmarkEn: 'Beside the entrance',
  directionsBn: 'সোজা যান',
  directionsEn: 'Go straight',
  mapLatitude: 23.725123,
  mapLongitude: 90.398456,
  mapTargetType: 'entrance',
  mapVerifiedAt: '2026-01-01T06:00:00.123456+06:00',
};

const detailedRoom: StaffRoom = {
  ...room,
  department_id: departmentId,
  landmark_bn: detailedChange.landmarkBn,
  landmark_en: detailedChange.landmarkEn,
  directions_bn: detailedChange.directionsBn,
  directions_en: detailedChange.directionsEn,
  map_latitude: detailedChange.mapLatitude,
  map_longitude: detailedChange.mapLongitude,
  map_target_type: 'entrance',
  map_verified_at: '2026-01-01T00:00:00.123456Z',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffRoomChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: room }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    null,
    {},
    { ...change, expectedRevision: 0 },
    { ...change, roomId, expectedRevision: null },
    { ...change, role: 'super-admin' },
    { ...change, landmarkBn: 'একটি স্থান' },
    { ...change, mapLatitude: 23 },
    { ...change, floorNumber: 0.5 },
    { ...change, directionsBn: 'x'.repeat(2001), directionsEn: 'Directions' },
    { ...detailedChange, mapVerifiedAt: '2026-01-01T00:00:00.1234567Z' },
  ])('rejects invalid input before fetching or starting a timer', async (input) => {
    expect(await sendStaffRoomChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the complete validated change with session cookies and no caching', async () => {
    expect(await sendStaffRoomChange(change)).toEqual({ status: 'saved', data: room });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.roomsPath, {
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
    expect(vi.getTimerCount()).toBe(0);
  });

  it('normalizes UUIDs and surrounding ordinary spaces before sending', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: detailedRoom }));

    expect(
      await sendStaffRoomChange({
        ...detailedChange,
        departmentId: departmentId.toUpperCase(),
        nameEn: '  Sample Room  ',
        buildingNameBn: ' প্রধান ভবন ',
        roomNumber: ' 101 ',
        directionsEn: ' Go straight ',
      }),
    ).toEqual({ status: 'saved', data: detailedRoom });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.roomsPath,
      expect.objectContaining({ body: JSON.stringify(detailedChange) }),
    );
  });

  it('accepts complete map data with an equivalent timezone representation', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: detailedRoom }));

    expect(await sendStaffRoomChange(detailedChange)).toEqual({
      status: 'saved',
      data: detailedRoom,
    });
  });

  it.each([
    ['2026-01-01T06:00:00.123456000+06:00', '2026-01-01T00:00:00.123456Z'],
    ['2026-01-01T00:00:00+06:00', '2025-12-31T18:00:00Z'],
    ['1969-12-31T23:59:59.999999Z', '1970-01-01T05:59:59.999999+06:00'],
  ])('compares timestamps precisely: %s', async (expected, actual) => {
    const data = { ...detailedRoom, map_verified_at: actual };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffRoomChange({ ...detailedChange, mapVerifiedAt: expected })).toEqual({
      status: 'saved',
      data,
    });
  });

  it.each(['2026-01-01T00:00:00.123457Z', '2026-01-01T00:00:00.1234567Z', '2026-01-01T00:00:00Z'])(
    'rejects a different or unsupported returned timestamp: %s',
    async (timestamp) => {
      fetchMock.mockResolvedValue(
        jsonResponse({ data: { ...detailedRoom, map_verified_at: timestamp } }),
      );

      expect(await sendStaffRoomChange(detailedChange)).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it.each([4, 5])('accepts an unchanged or incremented update revision: %s', async (revision) => {
    const data = { ...room, revision };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffRoomChange({ ...change, roomId, expectedRevision: 4 })).toEqual({
      status: 'saved',
      data,
    });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision: %s',
    async (revision) => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { ...room, revision } }));

      expect(await sendStaffRoomChange({ ...change, roomId, expectedRevision: 4 })).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...room, revision: Number.MAX_SAFE_INTEGER };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffRoomChange({
        ...change,
        roomId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('accepts deactivation and removal of optional room details', async () => {
    const data = { ...room, is_active: false, revision: 5 };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffRoomChange({
        ...change,
        roomId,
        expectedRevision: 4,
        isActive: false,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('rejects an update response identifying another room', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...room,
          room_id: 'a3000000-0000-4000-8000-000000000002',
          revision: 1,
        },
      }),
    );

    expect(await sendStaffRoomChange({ ...change, roomId, expectedRevision: 0 })).toEqual({
      status: 'outcome-unknown',
    });
  });

  it.each([
    ['hospital_id', '10000000-0000-4000-8000-000000000002'],
    ['department_id', null],
    ['slug', 'another-room'],
    ['name_bn', 'অন্য কক্ষ'],
    ['name_en', 'Another Room'],
    ['building_name_bn', 'অন্য ভবন'],
    ['building_name_en', 'Another Building'],
    ['floor_number', 1],
    ['floor_label_bn', 'দ্বিতীয় তলা'],
    ['floor_label_en', 'Second Floor'],
    ['room_number', '102'],
    ['landmark_bn', 'অন্য স্থান'],
    ['landmark_en', 'Another landmark'],
    ['directions_bn', 'বামে যান'],
    ['directions_en', 'Turn left'],
    ['is_active', false],
    ['map_latitude', 23.725124],
    ['map_longitude', 90.398457],
    ['map_target_type', 'building'],
    ['revision', 1],
  ] as const)('rejects a mismatched returned %s', async (field, value) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...detailedRoom, [field]: value } }));

    expect(await sendStaffRoomChange(detailedChange)).toEqual({
      status: 'outcome-unknown',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: room, extra: true },
    { data: { ...room, extra: true } },
    { data: { ...room, revision: '0' } },
    { data: { ...room, room_id: 'invalid' } },
    { data: { ...room, map_latitude: 23 } },
  ])('rejects malformed success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects unexpected complete map data when no map was submitted', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...room,
          map_latitude: detailedRoom.map_latitude,
          map_longitude: detailedRoom.map_longitude,
          map_target_type: detailedRoom.map_target_type,
          map_verified_at: detailedRoom.map_verified_at,
        },
      }),
    );

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    [400, 'INVALID_ROOM_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'ROOM_CHANGE_CONFLICT', 'conflict'],
    [409, 'ROOM_SLUG_CONFLICT', 'slug-conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
    [404, 'ROOM_NOT_FOUND', 'room-not-found'],
    [422, 'ROOM_REVISION_LIMIT', 'revision-limit'],
    [503, 'ROOM_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'ROOM_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffRoomChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected' } }],
    [403, { error: { code: 'MFA_REQUIRED' }, extra: true }],
    [503, {}],
    [201, { data: room }],
    [413, { error: { code: 'REQUEST_BODY_TOO_LARGE' } }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each(['text/html', 'text/plain', 'application/problem+json'])(
    'rejects an unsupported response content type: %s',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: room }), {
          headers: { 'Content-Type': contentType },
        }),
      );

      expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('rejects a missing response content type', async () => {
    const response = jsonResponse({ data: room });
    response.headers.delete('Content-Type');
    fetchMock.mockResolvedValue(response);

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: room }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'saved', data: room });
  });

  it('rejects malformed JSON and clears the timer', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts large valid bilingual directions within the room request limit', async () => {
    const directions = 'ক'.repeat(2000);
    const input = { ...change, directionsBn: directions, directionsEn: directions };
    const data = { ...room, directions_bn: directions, directions_en: directions };
    const bytes = new TextEncoder().encode(JSON.stringify(input)).byteLength;
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(bytes).toBeGreaterThan(staffApiConfig.mutationMaxBodyBytes);
    expect(bytes).toBeLessThanOrEqual(staffApiConfig.roomMutationMaxBodyBytes);
    expect(await sendStaffRoomChange(input)).toEqual({ status: 'saved', data });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffRoomChange(change)).toEqual({ status: 'outcome-unknown' });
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

    const pending = sendStaffRoomChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response arriving after the timeout', async () => {
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = sendStaffRoomChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: room }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body finishing after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: room });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffRoomChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: room });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
