import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { revokeStaffInvite } from '@/features/staff-invites/services/revoke-staff-invite';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-invites/services/revoke-staff-invite', () => ({
  revokeStaffInvite: vi.fn(),
}));

const revoke = vi.mocked(revokeStaffInvite);
const origin = 'http://localhost:3001';
const input = {
  hospitalId: '10000000-0000-4000-8000-00000000000a',
  inviteId: 'c0000000-0000-4000-8000-00000000000a',
};

function request(body: string = JSON.stringify(input), headers: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/staff-invites/revoke`, {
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

describe('POST /api/staff/staff-invites/revoke', () => {
  beforeEach(() => {
    revoke.mockReset();
    revoke.mockResolvedValue({ status: 'revoked' });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('revokes the invite without caching', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { revoked: true } });
    expect(revoke).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
      input,
    );
    expect(response.headers.get('Cache-Control')).toBe(
      'private, no-cache, no-store, must-revalidate, max-age=0',
    );
    expect(response.headers.get('Vary')).toBe('Cookie, Origin, Sec-Fetch-Site');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it.each([
    ['invalid', 400, 'INVALID_STAFF_INVITE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'SUPER_ADMIN_REQUIRED'],
    ['invite-not-found', 404, 'STAFF_INVITE_NOT_FOUND'],
    ['unavailable', 503, 'STAFF_INVITES_UNAVAILABLE'],
    ['outcome-unknown', 503, 'STAFF_INVITE_OUTCOME_UNKNOWN'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    revoke.mockResolvedValue({ status });

    const response = await POST(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
  });

  it('reports a thrown failure as an unknown outcome', async () => {
    revoke.mockRejectedValue(new Error('boom'));

    expect(await (await POST(request())).json()).toEqual({
      error: { code: 'STAFF_INVITE_OUTCOME_UNKNOWN' },
    });
  });

  it.each([
    {
      name: 'a foreign origin',
      body: undefined,
      headers: { Origin: 'https://example.invalid' },
      status: 403,
      code: 'INVALID_REQUEST_ORIGIN',
    },
    {
      name: 'a cross-site request',
      body: undefined,
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      status: 403,
      code: 'INVALID_REQUEST_ORIGIN',
    },
    {
      name: 'a text body',
      body: undefined,
      headers: { 'Content-Type': 'text/plain' },
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
    },
    {
      name: 'an oversized body',
      body: ' '.repeat(staffInvitesConfig.maxBodyBytes + 1),
      headers: {},
      status: 413,
      code: 'BODY_TOO_LARGE',
    },
    {
      name: 'a missing invite',
      body: JSON.stringify({ hospitalId: input.hospitalId }),
      headers: {},
      status: 400,
      code: 'INVALID_STAFF_INVITE',
    },
  ])('rejects $name before revoking', async ({ body, headers, status, code }) => {
    const response = await POST(request(body, headers));

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code } });
    expect(revoke).not.toHaveBeenCalled();
  });
});
