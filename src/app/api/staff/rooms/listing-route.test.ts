import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStaffRooms } from '@/features/staff-rooms/services/load-staff-rooms';
import { saveStaffRoom } from '@/features/staff-rooms/services/save-staff-room';

import { dynamic, GET } from './route';

vi.mock('@/features/staff-rooms/services/load-staff-rooms', () => ({
  loadStaffRooms: vi.fn(),
}));

vi.mock('@/features/staff-rooms/services/save-staff-room', () => ({
  saveStaffRoom: vi.fn(),
}));

const load = vi.mocked(loadStaffRooms);
const save = vi.mocked(saveStaffRoom);
const hospitalId = '10000000-0000-4000-8000-00000000000a';

const data = {
  user_id: '98000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  rooms: [
    {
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
    },
  ],
};

function request(query = `hospitalId=${hospitalId}`, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3001/api/staff/rooms?${query}`, {
    method: 'GET',
    headers,
  });
}

function expectPrivate(response: NextResponse) {
  expect(response.headers.get('Cache-Control')).toBe(
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  expect(response.headers.get('Expires')).toBe('0');
  expect(response.headers.get('Pragma')).toBe('no-cache');
  expect(response.headers.get('Vary')).toBe('Cookie');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
}

describe('GET /api/staff/rooms', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    load.mockResolvedValue({ status: 'resolved', data });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns validated data without caching or calling the save service', async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data });
    expect(load).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      { hospitalId },
    );
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('normalizes the hospital UUID', async () => {
    await GET(request(`hospitalId=${hospitalId.toUpperCase()}`));

    expect(load).toHaveBeenCalledWith(expect.any(Object), { hospitalId });
  });

  it('returns an empty authorized list', async () => {
    const emptyData = { ...data, rooms: [] };
    load.mockResolvedValue({ status: 'resolved', data: emptyData });

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: emptyData });
    expectPrivate(response);
  });

  it.each([
    '',
    'hospitalId=',
    'hospitalId=invalid',
    `hospitalId=${hospitalId}&hospitalId=${hospitalId}`,
    `hospitalId=${hospitalId}&hospitalId=invalid`,
    `hospitalId=${hospitalId}&role=super-admin`,
    `hospitalId=${hospitalId}&userId=${data.user_id}`,
    `HospitalId=${hospitalId}`,
    `hospitalId=${hospitalId}%20`,
  ])('rejects invalid query parameters: %s', async (query) => {
    const response = await GET(request(query));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_HOSPITAL_ID' },
    });
    expect(load).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it.each([
    ['invalid', 400, 'INVALID_HOSPITAL_ID'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['unavailable', 503, 'STAFF_ROOMS_UNAVAILABLE'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    load.mockResolvedValue({ status });

    const response = await GET(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
    expectPrivate(response);
  });

  it('makes request cookies available to the loader', async () => {
    load.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);

      return { status: 'resolved', data };
    });

    await GET(request(undefined, { Cookie: 'staff-session=existing' }));

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('forwards refreshed cookie chunks and preserves their options', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session.0',
            value: 'first',
            options: {
              path: '/',
              httpOnly: true,
              secure: true,
              sameSite: 'lax',
            },
          },
          {
            name: 'staff-session.1',
            value: 'second',
            options: { path: '/', maxAge: 3600 },
          },
        ],
        {
          'Cache-Control': 'public, max-age=3600',
          Location: 'https://example.invalid',
        },
      );

      expect(await cookies.getAll()).toEqual(
        expect.arrayContaining([
          { name: 'staff-session.0', value: 'first' },
          { name: 'staff-session.1', value: 'second' },
        ]),
      );

      return { status: 'resolved', data };
    });

    const response = await GET(request());

    expect(response.cookies.get('staff-session.0')).toMatchObject({
      value: 'first',
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
    expect(response.cookies.get('staff-session.1')).toMatchObject({
      value: 'second',
      path: '/',
      maxAge: 3600,
    });
    expect(response.headers.get('Location')).toBeNull();
    expectPrivate(response);
  });

  it('preserves cookie deletion on authentication failure', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: '',
            options: { path: '/', maxAge: 0 },
          },
        ],
        {},
      );

      return { status: 'signed-out' };
    });

    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(response.cookies.get('staff-session')).toMatchObject({
      value: '',
      path: '/',
      maxAge: 0,
    });
    expectPrivate(response);
  });

  it('preserves pending cookies and hides details when the loader throws', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: 'refreshed',
            options: { path: '/' },
          },
        ],
        {},
      );

      throw new Error('Private database details');
    });

    const response = await GET(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'STAFF_ROOMS_UNAVAILABLE' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(load).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
