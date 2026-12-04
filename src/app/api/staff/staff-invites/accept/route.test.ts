import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { acceptStaffInvite } from '@/features/staff-invites/services/accept-staff-invite';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-invites/services/accept-staff-invite', () => ({
  acceptStaffInvite: vi.fn(),
}));

const accept = vi.mocked(acceptStaffInvite);
const origin = 'http://localhost:3001';
const input = { token: 'Ab9_-'.repeat(8) + 'xyz', password: 'correct horse battery' };

function request(body: string = JSON.stringify(input), headers: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/staff-invites/accept`, {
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

describe('POST /api/staff/staff-invites/accept', () => {
  beforeEach(() => {
    accept.mockReset();
    accept.mockResolvedValue({ status: 'accepted' });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('accepts the invite without caching or a referrer', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { accepted: true } });
    expect(accept).toHaveBeenCalledExactlyOnceWith(input);
    expect(response.headers.get('Cache-Control')).toBe(
      'private, no-cache, no-store, must-revalidate, max-age=0',
    );
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('Vary')).toBe('Origin, Sec-Fetch-Site');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it.each([
    ['invalid', 400, 'INVALID_STAFF_INVITE'],
    ['invite-unavailable', 410, 'STAFF_INVITE_UNAVAILABLE'],
    ['account-exists', 409, 'STAFF_ACCOUNT_EXISTS'],
    ['weak-password', 422, 'WEAK_PASSWORD'],
    ['unavailable', 503, 'STAFF_INVITES_UNAVAILABLE'],
    ['outcome-unknown', 503, 'STAFF_INVITE_OUTCOME_UNKNOWN'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    accept.mockResolvedValue({ status });

    const response = await POST(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
  });

  it('reports a thrown failure as an unknown outcome', async () => {
    accept.mockRejectedValue(new Error('boom'));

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
      name: 'a short password',
      body: JSON.stringify({ ...input, password: 'short' }),
      headers: {},
      status: 400,
      code: 'INVALID_STAFF_INVITE',
    },
    {
      name: 'a chosen email',
      body: JSON.stringify({ ...input, email: 'other@example.org' }),
      headers: {},
      status: 400,
      code: 'INVALID_STAFF_INVITE',
    },
  ])('rejects $name before accepting', async ({ body, headers, status, code }) => {
    const response = await POST(request(body, headers));

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code } });
    expect(accept).not.toHaveBeenCalled();
  });
});
