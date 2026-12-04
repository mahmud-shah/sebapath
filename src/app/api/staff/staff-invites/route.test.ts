import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffInvite } from '@/features/staff-invites/services/create-staff-invite';
import { loadStaffInvites } from '@/features/staff-invites/services/load-staff-invites';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import { dynamic, GET, POST } from './route';

vi.mock('@/features/staff-invites/services/create-staff-invite', () => ({
  createStaffInvite: vi.fn(),
}));

vi.mock('@/features/staff-invites/services/load-staff-invites', () => ({
  loadStaffInvites: vi.fn(),
}));

const create = vi.mocked(createStaffInvite);
const load = vi.mocked(loadStaffInvites);
const origin = 'http://localhost:3001';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const inviteId = 'c0000000-0000-4000-8000-00000000000a';
const token = 'Ab9_-'.repeat(8) + 'xyz';
const input = { hospitalId, email: 'staff@example.org' };
const invite = {
  invite_id: inviteId,
  email: 'staff@example.org',
  created_at: '2026-12-05T10:00:00.123456+00:00',
  expires_at: '2026-12-07T10:00:00.123456+00:00',
  expired: false,
};

function postRequest(body: string = JSON.stringify(input), headers: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/staff-invites`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Sec-Fetch-Site': 'same-origin',
      'Content-Type': 'application/json',
      ...headers,
    },
    body,
  });
}

function getRequest(query: string) {
  return new NextRequest(`${origin}/api/staff/staff-invites${query}`);
}

function expectPrivate(response: NextResponse, vary: string) {
  expect(response.headers.get('Cache-Control')).toBe(
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  expect(response.headers.get('Expires')).toBe('0');
  expect(response.headers.get('Pragma')).toBe('no-cache');
  expect(response.headers.get('Vary')).toBe(vary);
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
}

describe('/api/staff/staff-invites', () => {
  beforeEach(() => {
    create.mockReset();
    load.mockReset();
    create.mockResolvedValue({
      status: 'created',
      data: { inviteId, email: 'staff@example.org', expiresAt: invite.expires_at, token },
    });
    load.mockResolvedValue({ status: 'resolved', data: [invite] });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  describe('GET', () => {
    it('lists the pending invites without caching', async () => {
      const response = await GET(getRequest(`?hospitalId=${hospitalId.toUpperCase()}`));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { invites: [invite] } });
      expect(load).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
        { hospitalId },
      );
      expectPrivate(response, 'Cookie');
    });

    it.each([
      '',
      '?hospitalId=x',
      `?hospitalId=${hospitalId}&hospitalId=${hospitalId}`,
      `?hospitalId=${hospitalId}&status=new`,
      `?id=${hospitalId}`,
    ])('rejects the query "%s"', async (query) => {
      const response = await GET(getRequest(query));

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code: 'INVALID_STAFF_INVITE_QUERY' } });
      expect(load).not.toHaveBeenCalled();
      expectPrivate(response, 'Cookie');
    });

    it.each([
      ['invalid', 400, 'INVALID_STAFF_INVITE_QUERY'],
      ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
      ['mfa-required', 403, 'MFA_REQUIRED'],
      ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
      ['forbidden', 403, 'SUPER_ADMIN_REQUIRED'],
      ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
      ['unavailable', 503, 'STAFF_INVITES_UNAVAILABLE'],
    ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
      load.mockResolvedValue({ status });

      const response = await GET(getRequest(`?hospitalId=${hospitalId}`));

      expect(response.status).toBe(httpStatus);
      expect(await response.json()).toEqual({ error: { code } });
    });

    it('reports a thrown failure as unavailable', async () => {
      load.mockRejectedValue(new Error('boom'));

      const response = await GET(getRequest(`?hospitalId=${hospitalId}`));

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: { code: 'STAFF_INVITES_UNAVAILABLE' } });
    });
  });

  describe('POST', () => {
    it('returns the invite link with the token in the fragment', async () => {
      const response = await POST(postRequest());

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        data: {
          inviteId,
          email: 'staff@example.org',
          expiresAt: invite.expires_at,
          inviteUrl: `${origin}${staffInvitesConfig.pagePath}#${token}`,
        },
      });
      expect(create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
        input,
      );
      expectPrivate(response, 'Cookie, Origin, Sec-Fetch-Site');
    });

    it('passes the normalized input to the service', async () => {
      await POST(
        postRequest(
          JSON.stringify({ hospitalId: hospitalId.toUpperCase(), email: ' Staff@Example.ORG ' }),
        ),
      );

      expect(create).toHaveBeenCalledWith(expect.any(Object), input);
    });

    it.each([
      ['invalid', 400, 'INVALID_STAFF_INVITE'],
      ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
      ['mfa-required', 403, 'MFA_REQUIRED'],
      ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
      ['forbidden', 403, 'SUPER_ADMIN_REQUIRED'],
      ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
      ['account-exists', 409, 'STAFF_ACCOUNT_EXISTS'],
      ['conflict', 409, 'STAFF_INVITE_CONFLICT'],
      ['unavailable', 503, 'STAFF_INVITES_UNAVAILABLE'],
      ['outcome-unknown', 503, 'STAFF_INVITE_OUTCOME_UNKNOWN'],
    ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
      create.mockResolvedValue({ status });

      const response = await POST(postRequest());

      expect(response.status).toBe(httpStatus);
      expect(await response.json()).toEqual({ error: { code } });
      expectPrivate(response, 'Cookie, Origin, Sec-Fetch-Site');
    });

    it('reports a thrown failure as an unknown outcome', async () => {
      create.mockRejectedValue(new Error('boom'));

      const response = await POST(postRequest());

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: { code: 'STAFF_INVITE_OUTCOME_UNKNOWN' } });
    });

    it.each([
      { name: 'a foreign origin', headers: { Origin: 'https://example.invalid' } },
      { name: 'a cross-site request', headers: { 'Sec-Fetch-Site': 'cross-site' } },
    ])('rejects $name', async ({ headers }) => {
      const response = await POST(postRequest(undefined, headers));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: { code: 'INVALID_REQUEST_ORIGIN' } });
      expect(create).not.toHaveBeenCalled();
    });

    it('rejects a missing origin', async () => {
      const request = postRequest();
      request.headers.delete('Origin');

      expect((await POST(request)).status).toBe(403);
      expect(create).not.toHaveBeenCalled();
    });

    it.each([
      {
        name: 'a text body',
        body: undefined,
        headers: { 'Content-Type': 'text/plain' },
        status: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE',
      },
      { name: 'malformed JSON', body: '{', headers: {}, status: 400, code: 'INVALID_JSON' },
      {
        name: 'an oversized body',
        body: ' '.repeat(staffInvitesConfig.maxBodyBytes + 1),
        headers: {},
        status: 413,
        code: 'BODY_TOO_LARGE',
      },
      {
        name: 'an extra field',
        body: JSON.stringify({ ...input, role: 'super-admin' }),
        headers: {},
        status: 400,
        code: 'INVALID_STAFF_INVITE',
      },
      {
        name: 'a bad email',
        body: JSON.stringify({ ...input, email: 'staff' }),
        headers: {},
        status: 400,
        code: 'INVALID_STAFF_INVITE',
      },
    ])('rejects $name before creating', async ({ body, headers, status, code }) => {
      const response = await POST(postRequest(body, headers));

      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: { code } });
      expect(create).not.toHaveBeenCalled();
      expectPrivate(response, 'Cookie, Origin, Sec-Fetch-Site');
    });
  });
});
