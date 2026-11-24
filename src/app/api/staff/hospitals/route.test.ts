import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStaffHospitals } from '@/features/staff-hospitals/services/load-staff-hospitals';
import type { StaffHospitalsResult } from '@/features/staff-hospitals/types/staff-hospitals-result';

import { dynamic, GET } from './route';

vi.mock('@/features/staff-hospitals/services/load-staff-hospitals', () => ({
  loadStaffHospitals: vi.fn(),
}));

vi.mock('@/features/staff-hospitals/services/save-staff-hospital', () => ({
  saveStaffHospital: vi.fn(),
}));

const loadMock = vi.mocked(loadStaffHospitals);

const data = {
  user_id: 'a8000000-0000-4000-8000-000000000001',
  hospitals: [
    {
      hospital_id: 'a0000000-0000-4000-8000-000000000001',
      name_bn: 'ডেমো হাসপাতাল',
      name_en: 'Demo Hospital',
      is_demo: true,
      is_active: false,
    },
  ],
};

function createRequest() {
  return new NextRequest('http://localhost:3001/api/staff/hospitals', {
    headers: {
      Cookie: 'staff-session=original',
    },
  });
}

function expectPrivateResponse(response: Response) {
  expect(response.headers.get('Cache-Control')).toBe(
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  expect(response.headers.get('Expires')).toBe('0');
  expect(response.headers.get('Pragma')).toBe('no-cache');
  expect(response.headers.get('Vary')).toBe('Cookie');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(response.headers.get('Content-Type')).toContain('application/json');
  expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
}

describe('GET /api/staff/hospitals', () => {
  beforeEach(() => {
    loadMock.mockReset();
    loadMock.mockResolvedValue({
      status: 'resolved',
      data,
    });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the validated hospital data without caching', async () => {
    const response = await GET(createRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data });
    expect(loadMock).toHaveBeenCalledOnce();
    expectPrivateResponse(response);
  });

  it('returns an empty authorized list', async () => {
    loadMock.mockResolvedValue({
      status: 'resolved',
      data: {
        user_id: data.user_id,
        hospitals: [],
      },
    });

    const response = await GET(createRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        user_id: data.user_id,
        hospitals: [],
      },
    });
    expectPrivateResponse(response);
  });

  it.each([
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'STAFF_ACCESS_REQUIRED'],
    ['unavailable', 503, 'STAFF_HOSPITALS_UNAVAILABLE'],
  ] as const)('maps %s to HTTP %s', async (status, expectedStatus, code) => {
    loadMock.mockResolvedValue({ status });

    const response = await GET(createRequest());

    expect(response.status).toBe(expectedStatus);
    expect(await response.json()).toEqual({
      error: { code },
    });
    expectPrivateResponse(response);
  });

  it('handles unexpected loader failures without exposing their details', async () => {
    loadMock.mockRejectedValue(new Error('Private database details'));

    const response = await GET(createRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'STAFF_HOSPITALS_UNAVAILABLE' },
    });
    expectPrivateResponse(response);
  });

  it('makes request cookies available to the loader', async () => {
    loadMock.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([
        {
          name: 'staff-session',
          value: 'original',
        },
      ]);

      return { status: 'resolved', data };
    });

    await GET(createRequest());

    expect(loadMock).toHaveBeenCalledOnce();
  });

  it('forwards refreshed cookies and preserves their options', async () => {
    const request = createRequest();

    loadMock.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: 'refreshed',
            options: {
              path: '/',
              httpOnly: true,
              secure: true,
              sameSite: 'lax',
              maxAge: 3600,
            },
          },
        ],
        {},
      );

      expect(await cookies.getAll()).toContainEqual({
        name: 'staff-session',
        value: 'refreshed',
      });

      return { status: 'resolved', data };
    });

    const response = await GET(request);
    const cookie = response.cookies.get('staff-session');

    expect(request.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(cookie).toMatchObject({
      name: 'staff-session',
      value: 'refreshed',
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 3600,
    });
    expectPrivateResponse(response);
  });

  it('forwards all refreshed cookie chunks', async () => {
    loadMock.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session.0',
            value: 'first',
            options: { path: '/' },
          },
          {
            name: 'staff-session.1',
            value: 'second',
            options: { path: '/' },
          },
        ],
        {},
      );

      return { status: 'resolved', data };
    });

    const response = await GET(createRequest());

    expect(response.cookies.get('staff-session.0')?.value).toBe('first');
    expect(response.cookies.get('staff-session.1')?.value).toBe('second');
  });

  it('preserves cookie deletion on an authentication failure', async () => {
    loadMock.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: '',
            options: {
              path: '/',
              maxAge: 0,
            },
          },
        ],
        {},
      );

      return { status: 'signed-out' };
    });

    const response = await GET(createRequest());

    expect(response.status).toBe(401);
    expect(response.cookies.get('staff-session')).toMatchObject({
      name: 'staff-session',
      value: '',
      path: '/',
      maxAge: 0,
    });
    expectPrivateResponse(response);
  });

  it('preserves pending cookies if the loader subsequently throws', async () => {
    loadMock.mockImplementation(async (cookies): Promise<StaffHospitalsResult> => {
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

      throw new Error('Unexpected failure after refresh');
    });

    const response = await GET(createRequest());

    expect(response.status).toBe(503);
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expectPrivateResponse(response);
  });

  it('enforces private response headers despite adapter header values', async () => {
    loadMock.mockImplementation(async (cookies) => {
      await cookies.setAll([], {
        'Cache-Control': 'public, max-age=3600',
        Expires: 'Wed, 01 Jan 2031 00:00:00 GMT',
        'Access-Control-Allow-Origin': '*',
        'X-Internal-Test': 'private-value',
      });

      return { status: 'resolved', data };
    });

    const response = await GET(createRequest());

    expectPrivateResponse(response);
    expect(response.headers.get('X-Internal-Test')).toBeNull();
  });
});
