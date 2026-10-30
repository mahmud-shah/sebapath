import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadHospitalAdminMembership } from '@/features/staff-admin/services/load-hospital-admin-membership';
import type { HospitalAdminMembershipResult } from '@/features/staff-admin/types/hospital-admin-membership-result';
import { staffApiConfig } from '@/shared/config/staff-api';

import { GET } from './route';

vi.mock('@/features/staff-admin/services/load-hospital-admin-membership', () => ({
  loadHospitalAdminMembership: vi.fn(),
}));

vi.mock('@/features/staff-admin/services/change-hospital-admin', () => ({
  changeHospitalAdmin: vi.fn(),
}));

const serviceMock = vi.mocked(loadHospitalAdminMembership);
const hospitalId = '10000000-0000-4000-8000-000000000001';
const userId = '99000000-0000-4000-8000-000000000002';
const baseUrl = `http://localhost:3001${staffApiConfig.hospitalAdminPath}`;
const validQuery = `hospitalId=${hospitalId}&userId=${userId}`;

const membershipData = {
  hospital_id: hospitalId,
  user_id: userId,
  membership: {
    is_active: true,
    revision: 7,
  },
};

function createRequest(query: string = validQuery, headers: Record<string, string> = {}) {
  return new NextRequest(`${baseUrl}?${query}`, {
    method: 'GET',
    headers,
  });
}

function expectPrivateResponse(response: Response) {
  expect(response.headers.get('Cache-Control')).toBe(
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  expect(response.headers.get('Expires')).toBe('0');
  expect(response.headers.get('Pragma')).toBe('no-cache');
  expect(response.headers.get('Vary')).toBe('Cookie, Origin, Sec-Fetch-Site');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
}

describe('GET /api/staff/hospital-admins', () => {
  beforeEach(() => {
    serviceMock.mockReset();
    serviceMock.mockResolvedValue({
      status: 'resolved',
      data: membershipData,
    });
  });

  it('passes the validated query to the lookup service', async () => {
    const response = await GET(createRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: membershipData });
    expect(serviceMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      { hospitalId, userId },
    );
    expectPrivateResponse(response);
  });

  it.each([null, { is_active: false, revision: 8 }])(
    'preserves absent and inactive memberships',
    async (membership) => {
      const data = { ...membershipData, membership };
      serviceMock.mockResolvedValue({ status: 'resolved', data });

      const response = await GET(createRequest());

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data });
      expectPrivateResponse(response);
    },
  );

  it('normalizes uppercase UUID query values', async () => {
    const uppercaseId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA';
    const lowercaseId = uppercaseId.toLowerCase();

    serviceMock.mockResolvedValue({
      status: 'resolved',
      data: { ...membershipData, user_id: lowercaseId },
    });

    const response = await GET(createRequest(`hospitalId=${hospitalId}&userId=${uppercaseId}`));

    expect(response.status).toBe(200);
    expect(serviceMock).toHaveBeenCalledWith(expect.any(Object), {
      hospitalId,
      userId: lowercaseId,
    });
  });

  it.each([
    '',
    `hospitalId=${hospitalId}`,
    `userId=${userId}`,
    `hospitalId=&userId=${userId}`,
    `hospitalId=${hospitalId}&userId=invalid`,
    `${validQuery}&hospitalId=${hospitalId}`,
    `${validQuery}&userId=${userId}`,
    `${validQuery}&role=super-admin`,
    `${validQuery}&__proto__=unexpected`,
  ])('rejects invalid query parameters: %s', async (query) => {
    const response = await GET(createRequest(query));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_MEMBERSHIP_QUERY' },
    });
    expect(serviceMock).not.toHaveBeenCalled();
    expectPrivateResponse(response);
  });

  const failures: {
    result: HospitalAdminMembershipResult;
    status: number;
    code: string;
  }[] = [
    {
      result: { status: 'invalid' },
      status: 400,
      code: 'INVALID_MEMBERSHIP_QUERY',
    },
    {
      result: { status: 'signed-out' },
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    },
    {
      result: { status: 'mfa-required' },
      status: 403,
      code: 'MFA_REQUIRED',
    },
    {
      result: { status: 'account-unavailable' },
      status: 403,
      code: 'STAFF_ACCOUNT_UNAVAILABLE',
    },
    {
      result: { status: 'forbidden' },
      status: 403,
      code: 'SUPER_ADMIN_REQUIRED',
    },
    {
      result: { status: 'hospital-not-found' },
      status: 404,
      code: 'HOSPITAL_NOT_FOUND',
    },
    {
      result: { status: 'unavailable' },
      status: 503,
      code: 'MEMBERSHIP_LOOKUP_UNAVAILABLE',
    },
  ];

  it.each(failures)('maps $code to HTTP $status', async ({ result, status, code }) => {
    serviceMock.mockResolvedValue(result);

    const response = await GET(createRequest());

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code } });
    expect(serviceMock).toHaveBeenCalledTimes(1);
    expectPrivateResponse(response);
  });

  it('does not expose unexpected service errors', async () => {
    serviceMock.mockRejectedValue(new Error('PRIVATE_DATABASE_DETAILS'));

    const response = await GET(createRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'MEMBERSHIP_LOOKUP_UNAVAILABLE' },
    });
    expectPrivateResponse(response);
  });

  it.each(['resolved', 'forbidden', 'throws'] as const)(
    'preserves refreshed cookies for the %s outcome',
    async (outcome) => {
      serviceMock.mockImplementation(async (cookies) => {
        expect(await cookies.getAll()).toEqual(
          expect.arrayContaining([{ name: 'staff-session', value: 'old' }]),
        );

        await cookies.setAll(
          [
            {
              name: 'staff-session',
              value: 'refreshed',
              options: {
                httpOnly: true,
                secure: true,
                sameSite: 'lax',
                path: '/',
              },
            },
            {
              name: 'old-session-chunk',
              value: '',
              options: { path: '/', maxAge: 0 },
            },
          ],
          {
            'Cache-Control': 'public, max-age=3600',
            'X-Untrusted': 'do-not-forward',
          },
        );

        expect(await cookies.getAll()).toEqual(
          expect.arrayContaining([{ name: 'staff-session', value: 'refreshed' }]),
        );

        if (outcome === 'throws') {
          throw new Error('PRIVATE_INTERNAL_ERROR');
        }

        if (outcome === 'forbidden') {
          return { status: 'forbidden' };
        }

        return { status: 'resolved', data: membershipData };
      });

      const response = await GET(createRequest(validQuery, { Cookie: 'staff-session=old' }));

      expect(response.status).toBe(
        outcome === 'resolved' ? 200 : outcome === 'forbidden' ? 403 : 503,
      );
      expect(response.cookies.get('staff-session')).toMatchObject({
        value: 'refreshed',
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      });
      expect(response.cookies.get('old-session-chunk')).toMatchObject({
        value: '',
        maxAge: 0,
        path: '/',
      });
      expect(response.headers.get('X-Untrusted')).toBeNull();
      expectPrivateResponse(response);
    },
  );
});
