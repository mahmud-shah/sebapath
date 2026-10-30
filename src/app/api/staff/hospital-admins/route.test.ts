import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { changeHospitalAdmin } from '@/features/staff-admin/services/change-hospital-admin';
import type { HospitalAdminChangeResult } from '@/features/staff-admin/types/hospital-admin-change-result';
import { staffApiConfig } from '@/shared/config/staff-api';

import { POST } from './route';

vi.mock('@/features/staff-admin/services/change-hospital-admin', () => ({
  changeHospitalAdmin: vi.fn(),
}));

vi.mock('@/features/staff-admin/services/load-hospital-admin-membership', () => ({
  loadHospitalAdminMembership: vi.fn(),
}));

const serviceMock = vi.mocked(changeHospitalAdmin);
const origin = 'http://localhost:3001';
const url = `${origin}${staffApiConfig.hospitalAdminPath}`;

const input = {
  hospitalId: '10000000-0000-4000-8000-000000000001',
  userId: '99000000-0000-4000-8000-000000000002',
  isActive: true,
  expectedRevision: null,
};

function createRequest(
  body: string = JSON.stringify(input),
  headerOverrides: Record<string, string> = {},
) {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      'Sec-Fetch-Site': 'same-origin',
      ...headerOverrides,
    },
    body,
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

describe('POST /api/staff/hospital-admins', () => {
  beforeEach(() => {
    serviceMock.mockReset();
    serviceMock.mockResolvedValue({ status: 'saved', revision: 0 });
  });

  it('submits validated input and returns the saved revision', async () => {
    const response = await POST(createRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { revision: 0 } });
    expect(serviceMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      input,
    );
    expectPrivateResponse(response);
  });

  it.each([
    'https://attacker.example',
    'http://localhost:3002',
    'https://localhost:3001',
    `${origin}/`,
    'null',
    '',
  ])('rejects a nonmatching origin: %s', async (requestOrigin) => {
    const response = await POST(createRequest(undefined, { Origin: requestOrigin }));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_REQUEST_ORIGIN' },
    });
    expect(serviceMock).not.toHaveBeenCalled();
    expectPrivateResponse(response);
  });

  it('rejects a missing Origin header', async () => {
    const request = createRequest();
    request.headers.delete('origin');

    const response = await POST(request);

    expect(response.status).toBe(403);
    expect(serviceMock).not.toHaveBeenCalled();
  });

  it.each(['cross-site', 'same-site', 'none', 'unexpected'])(
    'rejects conflicting Fetch Metadata: %s',
    async (fetchSite) => {
      const response = await POST(createRequest(undefined, { 'Sec-Fetch-Site': fetchSite }));

      expect(response.status).toBe(403);
      expect(serviceMock).not.toHaveBeenCalled();
    },
  );

  it('accepts a matching origin when Fetch Metadata is absent', async () => {
    const request = createRequest();
    request.headers.delete('sec-fetch-site');

    expect((await POST(request)).status).toBe(200);
    expect(serviceMock).toHaveBeenCalledTimes(1);
  });

  it('checks origin before attempting to parse the body', async () => {
    const response = await POST(createRequest('{', { Origin: 'https://attacker.example' }));

    expect(response.status).toBe(403);
    expect(serviceMock).not.toHaveBeenCalled();
  });

  it('rejects unsupported content types', async () => {
    const response = await POST(
      createRequest(JSON.stringify(input), { 'Content-Type': 'text/plain' }),
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      error: { code: 'UNSUPPORTED_MEDIA_TYPE' },
    });
    expect(serviceMock).not.toHaveBeenCalled();
    expectPrivateResponse(response);
  });

  it('accepts JSON with a charset parameter', async () => {
    const response = await POST(
      createRequest(undefined, {
        'Content-Type': 'application/json; charset=utf-8',
      }),
    );

    expect(response.status).toBe(200);
  });

  it.each(['{', '', '{"hospitalId":'])('rejects malformed JSON', async (body) => {
    const response = await POST(createRequest(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_JSON' },
    });
    expect(serviceMock).not.toHaveBeenCalled();
  });

  it('rejects oversized bodies even when Content-Length is misleading', async () => {
    const response = await POST(
      createRequest(' '.repeat(staffApiConfig.mutationMaxBodyBytes + 1), {
        'Content-Length': '1',
      }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: { code: 'BODY_TOO_LARGE' },
    });
    expect(serviceMock).not.toHaveBeenCalled();
    expectPrivateResponse(response);
  });

  it.each([
    null,
    [],
    { ...input, role: 'super-admin' },
    { ...input, isActive: false },
    { ...input, expectedRevision: -1 },
  ])('rejects invalid role-change input', async (body) => {
    const response = await POST(createRequest(JSON.stringify(body)));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_ROLE_CHANGE' },
    });
    expect(serviceMock).not.toHaveBeenCalled();
  });

  const failures: {
    result: HospitalAdminChangeResult;
    status: number;
    code: string;
  }[] = [
    { result: { status: 'invalid' }, status: 400, code: 'INVALID_ROLE_CHANGE' },
    {
      result: { status: 'signed-out' },
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    },
    { result: { status: 'mfa-required' }, status: 403, code: 'MFA_REQUIRED' },
    {
      result: { status: 'account-unavailable' },
      status: 403,
      code: 'STAFF_ACCOUNT_UNAVAILABLE',
    },
    { result: { status: 'forbidden' }, status: 403, code: 'SUPER_ADMIN_REQUIRED' },
    { result: { status: 'conflict' }, status: 409, code: 'ROLE_CHANGE_CONFLICT' },
    {
      result: { status: 'hospital-not-found' },
      status: 404,
      code: 'HOSPITAL_NOT_FOUND',
    },
    {
      result: { status: 'membership-not-found' },
      status: 404,
      code: 'HOSPITAL_ADMIN_NOT_FOUND',
    },
    {
      result: { status: 'user-not-eligible' },
      status: 422,
      code: 'ADMIN_USER_NOT_ELIGIBLE',
    },
    {
      result: { status: 'unavailable' },
      status: 503,
      code: 'ROLE_CHANGE_UNAVAILABLE',
    },
    {
      result: { status: 'outcome-unknown' },
      status: 503,
      code: 'ROLE_CHANGE_OUTCOME_UNKNOWN',
    },
  ];

  it.each(failures)('maps $code to HTTP $status', async ({ result, status, code }) => {
    serviceMock.mockResolvedValue(result);

    const response = await POST(createRequest());

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code } });
    expect(serviceMock).toHaveBeenCalledTimes(1);
    expectPrivateResponse(response);
  });

  it.each([false, true])(
    'preserves refreshed cookies when the service throws=%s',
    async (shouldThrow) => {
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

        if (shouldThrow) {
          throw new Error('PRIVATE_INTERNAL_ERROR');
        }

        return { status: 'conflict' };
      });

      const response = await POST(createRequest(undefined, { Cookie: 'staff-session=old' }));

      expect(response.status).toBe(shouldThrow ? 503 : 409);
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
      expect(await response.json()).toEqual({
        error: {
          code: shouldThrow ? 'ROLE_CHANGE_OUTCOME_UNKNOWN' : 'ROLE_CHANGE_CONFLICT',
        },
      });
      expect(serviceMock).toHaveBeenCalledTimes(1);
      expectPrivateResponse(response);
    },
  );
});
