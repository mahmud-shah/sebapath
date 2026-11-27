import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { findStaffUser } from '@/features/staff-admin/services/find-staff-user';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-admin/services/find-staff-user', () => ({
  findStaffUser: vi.fn(),
}));

const lookup = vi.mocked(findStaffUser);
const origin = 'http://localhost:3001';

const query = { email: 'admin@example.com' };

const found = { email: 'admin@example.com', user_id: '98000000-0000-4000-8000-00000000000b' };

function request(body: string = JSON.stringify(query), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/staff-users/lookup`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Sec-Fetch-Site': 'same-origin',
      'Content-Type': 'application/json',
      ...overrides,
    },
    body,
  });
}

function expectPrivate(response: NextResponse) {
  expect(response.headers.get('Cache-Control')).toBe(
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  expect(response.headers.get('Expires')).toBe('0');
  expect(response.headers.get('Pragma')).toBe('no-cache');
  expect(response.headers.get('Vary')).toBe('Cookie, Origin, Sec-Fetch-Site');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
}

describe('POST /api/staff/staff-users/lookup', () => {
  beforeEach(() => {
    lookup.mockReset();
    lookup.mockResolvedValue({ status: 'resolved', data: found });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the lookup result without caching', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: found });
    expect(lookup).toHaveBeenCalledWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      query,
    );
    expect(lookup).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });

  it('passes the normalized email to the service', async () => {
    await POST(request(JSON.stringify({ email: '  Admin@Example.com ' })));

    expect(lookup).toHaveBeenCalledWith(expect.any(Object), query);
  });

  it.each([
    ['invalid', 400, 'INVALID_EMAIL'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'SUPER_ADMIN_REQUIRED'],
    ['ambiguous', 409, 'STAFF_EMAIL_AMBIGUOUS'],
    ['unavailable', 503, 'STAFF_USER_LOOKUP_UNAVAILABLE'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    lookup.mockResolvedValue({ status });

    const response = await POST(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
    expectPrivate(response);
  });

  it.each(['https://example.invalid', 'null', 'http://localhost:3002'])(
    'rejects origin %s before parsing the body',
    async (value) => {
      const response = await POST(request('{', { Origin: value }));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_REQUEST_ORIGIN' },
      });
      expect(lookup).not.toHaveBeenCalled();
      expectPrivate(response);
    },
  );

  it('rejects a missing origin', async () => {
    const input = request();
    input.headers.delete('Origin');

    const response = await POST(input);

    expect(response.status).toBe(403);
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it.each(['cross-site', 'same-site', 'none'])('rejects fetch-site %s', async (value) => {
    const response = await POST(request(undefined, { 'Sec-Fetch-Site': value }));

    expect(response.status).toBe(403);
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts a missing fetch-site header when origin matches', async () => {
    const input = request();
    input.headers.delete('Sec-Fetch-Site');

    expect((await POST(input)).status).toBe(200);
  });

  it('rejects unsupported content types', async () => {
    const response = await POST(request(undefined, { 'Content-Type': 'text/plain' }));

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      error: { code: 'UNSUPPORTED_MEDIA_TYPE' },
    });
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('rejects a missing content type', async () => {
    const input = request();
    input.headers.delete('Content-Type');

    const response = await POST(input);

    expect(response.status).toBe(415);
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts JSON with a charset parameter', async () => {
    const response = await POST(
      request(undefined, { 'Content-Type': 'application/json; charset=utf-8' }),
    );

    expect(response.status).toBe(200);
  });

  it.each(['{', ''])('rejects malformed or empty JSON', async (body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_JSON' } });
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('enforces the lookup byte limit despite an understated content-length', async () => {
    const response = await POST(
      request(' '.repeat(staffApiConfig.mutationMaxBodyBytes + 1), {
        'Content-Length': '1',
      }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('counts UTF-8 bytes rather than JavaScript string length', async () => {
    const body = JSON.stringify({
      ...query,
      email: 'ক'.repeat(Math.floor(staffApiConfig.mutationMaxBodyBytes / 2)),
    });

    expect(body.length).toBeLessThan(staffApiConfig.mutationMaxBodyBytes);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.mutationMaxBodyBytes,
    );

    const response = await POST(request(body));

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(lookup).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts a valid JSON body exactly at the byte limit', async () => {
    const json = JSON.stringify(query);
    const remaining =
      staffApiConfig.mutationMaxBodyBytes - new TextEncoder().encode(json).byteLength;
    const body = json + ' '.repeat(remaining);

    expect(new TextEncoder().encode(body).byteLength).toBe(staffApiConfig.mutationMaxBodyBytes);
    expect((await POST(request(body))).status).toBe(200);
    expect(lookup).toHaveBeenCalledWith(expect.any(Object), query);
  });

  it.each([null, [], {}, { email: 'no-at' }, { ...query, hospitalId: 'x' }])(
    'rejects invalid request shapes before looking up',
    async (input) => {
      const response = await POST(request(JSON.stringify(input)));

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code: 'INVALID_EMAIL' } });
      expect(lookup).not.toHaveBeenCalled();
      expectPrivate(response);
    },
  );

  it('makes request cookies available to the service', async () => {
    lookup.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);
      return { status: 'resolved', data: found };
    });

    await POST(request(undefined, { Cookie: 'staff-session=existing' }));
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('forwards refreshed cookie chunks and enforces private headers', async () => {
    lookup.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session.0',
            value: 'first',
            options: { path: '/', httpOnly: true, secure: true, sameSite: 'lax' },
          },
          {
            name: 'staff-session.1',
            value: 'second',
            options: { path: '/', maxAge: 3600 },
          },
        ],
        { 'Cache-Control': 'public, max-age=3600', Location: 'https://example.invalid' },
      );

      expect(await cookies.getAll()).toEqual(
        expect.arrayContaining([
          { name: 'staff-session.0', value: 'first' },
          { name: 'staff-session.1', value: 'second' },
        ]),
      );

      return { status: 'resolved', data: found };
    });

    const response = await POST(request());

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

  it('preserves cookie deletion when authentication fails', async () => {
    lookup.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [{ name: 'staff-session', value: '', options: { path: '/', maxAge: 0 } }],
        {},
      );
      return { status: 'signed-out' };
    });

    const response = await POST(request());

    expect(response.status).toBe(401);
    expect(response.cookies.get('staff-session')).toMatchObject({
      value: '',
      maxAge: 0,
    });
    expectPrivate(response);
  });

  it('preserves pending cookies and hides details if the lookup throws', async () => {
    lookup.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [{ name: 'staff-session', value: 'refreshed', options: { path: '/' } }],
        {},
      );
      throw new Error('Private database or credential detail');
    });

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'STAFF_USER_LOOKUP_UNAVAILABLE' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(lookup).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
