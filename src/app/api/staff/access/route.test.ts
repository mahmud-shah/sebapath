import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStaffAccess } from '@/features/staff-auth/services/load-staff-access';
import type { StaffAccessResult } from '@/features/staff-auth/types/staff-access-result';

import { GET } from './route';

vi.mock('@/features/staff-auth/services/load-staff-access', () => ({
  loadStaffAccess: vi.fn(),
}));

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const accessMock = vi.mocked(loadStaffAccess);

function createRequest() {
  return new NextRequest('http://localhost:3001/api/staff/access', {
    headers: {
      Cookie: 'staff-test=original',
    },
  });
}

const outcomes = [
  {
    result: {
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'none',
        hospital_ids: [],
      },
    },
    status: 200,
    body: {
      data: {
        user_id: userId,
        role: 'none',
        hospital_ids: [],
      },
    },
  },
  {
    result: {
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'hospital-admin',
        hospital_ids: [hospitalId],
      },
    },
    status: 200,
    body: {
      data: {
        user_id: userId,
        role: 'hospital-admin',
        hospital_ids: [hospitalId],
      },
    },
  },
  {
    result: {
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'super-admin',
        hospital_ids: [],
      },
    },
    status: 200,
    body: {
      data: {
        user_id: userId,
        role: 'super-admin',
        hospital_ids: [],
      },
    },
  },
  {
    result: { status: 'signed-out' },
    status: 401,
    body: { error: { code: 'AUTHENTICATION_REQUIRED' } },
  },
  {
    result: { status: 'mfa-required' },
    status: 403,
    body: { error: { code: 'MFA_REQUIRED' } },
  },
  {
    result: { status: 'account-unavailable' },
    status: 403,
    body: { error: { code: 'STAFF_ACCOUNT_UNAVAILABLE' } },
  },
  {
    result: { status: 'unavailable' },
    status: 503,
    body: { error: { code: 'STAFF_ACCESS_UNAVAILABLE' } },
  },
] satisfies {
  result: StaffAccessResult;
  status: number;
  body: unknown;
}[];

describe('GET /api/staff/access', () => {
  beforeEach(() => {
    accessMock.mockReset();
  });

  it.each(outcomes)(
    'maps $result.status to HTTP $status and prevents caching',
    async ({ result, status, body }) => {
      accessMock.mockResolvedValue(result);

      const response = await GET(createRequest());

      expect(response.status).toBe(status);
      expect(await response.json()).toEqual(body);
      expect(response.headers.get('Cache-Control')).toBe(
        'private, no-cache, no-store, must-revalidate, max-age=0',
      );
      expect(response.headers.get('Expires')).toBe('0');
      expect(response.headers.get('Pragma')).toBe('no-cache');
      expect(response.headers.get('Vary')).toBe('Cookie');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Content-Type')).toContain('application/json');
      expect(accessMock).toHaveBeenCalledTimes(1);
    },
  );

  it('provides request cookies to the service', async () => {
    accessMock.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-test', value: 'original' }]);

      return { status: 'signed-out' };
    });

    await GET(createRequest());

    expect(accessMock).toHaveBeenCalledTimes(1);
  });

  it.each(outcomes)('preserves cookie updates for $result.status', async ({ result, status }) => {
    accessMock.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-test',
            value: 'refreshed',
            options: {
              path: '/',
              httpOnly: true,
              secure: true,
              sameSite: 'lax',
              maxAge: 3600,
            },
          },
          {
            name: 'staff-old',
            value: '',
            options: {
              path: '/',
              maxAge: 0,
            },
          },
        ],
        {
          'Cache-Control': 'public, max-age=3600',
          Expires: 'Wed, 01 Jan 2031 00:00:00 GMT',
          Pragma: 'cache',
        },
      );

      expect(await cookies.getAll()).toContainEqual({
        name: 'staff-test',
        value: 'refreshed',
      });

      return result;
    });

    const response = await GET(createRequest());

    expect(response.status).toBe(status);
    expect(response.cookies.get('staff-test')).toMatchObject({
      name: 'staff-test',
      value: 'refreshed',
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 3600,
    });
    expect(response.cookies.get('staff-old')).toMatchObject({
      name: 'staff-old',
      value: '',
      path: '/',
      maxAge: 0,
    });
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(response.headers.get('Cache-Control')).not.toContain('public');
    expect(response.headers.get('Expires')).toBe('0');
    expect(response.headers.get('Pragma')).toBe('no-cache');
  });

  it('preserves cookie updates when the service throws', async () => {
    accessMock.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-test',
            value: '',
            options: { path: '/', maxAge: 0 },
          },
        ],
        {},
      );

      throw new Error('Internal authentication details');
    });

    const response = await GET(createRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'STAFF_ACCESS_UNAVAILABLE' },
    });
    expect(response.cookies.get('staff-test')).toMatchObject({
      value: '',
      maxAge: 0,
    });
    expect(response.headers.get('Cache-Control')).toContain('no-store');
  });

  it('uses the latest cookie value when the adapter updates it twice', async () => {
    accessMock.mockImplementation(async (cookies) => {
      await cookies.setAll([{ name: 'staff-test', value: 'first', options: { path: '/' } }], {});

      await cookies.setAll([{ name: 'staff-test', value: 'second', options: { path: '/' } }], {});

      return { status: 'signed-out' };
    });

    const response = await GET(createRequest());

    expect(response.cookies.get('staff-test')?.value).toBe('second');
  });

  it('does not forward unrelated adapter headers', async () => {
    accessMock.mockImplementation(async (cookies) => {
      await cookies.setAll([], {
        'Content-Type': 'text/html',
        'X-Middleware-Next': '1',
        'X-Internal-Debug': 'private details',
      });

      return { status: 'signed-out' };
    });

    const response = await GET(createRequest());

    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.headers.has('X-Middleware-Next')).toBe(false);
    expect(response.headers.has('X-Internal-Debug')).toBe(false);
  });
});
