import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { openStaffInvite } from '@/features/staff-invites/services/open-staff-invite';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-invites/services/open-staff-invite', () => ({
  openStaffInvite: vi.fn(),
}));

const open = vi.mocked(openStaffInvite);
const origin = 'http://localhost:3001';
const token = 'Ab9_-'.repeat(8) + 'xyz';
const opened = {
  email: 'staff@example.org',
  expiresAt: '2026-12-07T10:00:00.123456+00:00',
  hospitalNameBn: 'ঢাকা মেডিকেল',
  hospitalNameEn: 'Dhaka Medical',
};

function request(body: string = JSON.stringify({ token }), headers: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/staff-invites/open`, {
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

describe('POST /api/staff/staff-invites/open', () => {
  beforeEach(() => {
    open.mockReset();
    open.mockResolvedValue({ status: 'opened', data: opened });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the invite without caching or a referrer', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: opened });
    expect(open).toHaveBeenCalledExactlyOnceWith({ token });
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
    ['unavailable', 503, 'STAFF_INVITES_UNAVAILABLE'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    open.mockResolvedValue({ status });

    const response = await POST(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
    expect(response.headers.get('Cache-Control')).toContain('no-store');
  });

  it('reports a thrown failure as unavailable', async () => {
    open.mockRejectedValue(new Error('boom'));

    expect(await (await POST(request())).json()).toEqual({
      error: { code: 'STAFF_INVITES_UNAVAILABLE' },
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
      name: 'a short token',
      body: JSON.stringify({ token: 'abc' }),
      headers: {},
      status: 400,
      code: 'INVALID_STAFF_INVITE',
    },
    {
      name: 'an extra field',
      body: JSON.stringify({ token, email: 'a@b' }),
      headers: {},
      status: 400,
      code: 'INVALID_STAFF_INVITE',
    },
  ])('rejects $name before opening', async ({ body, headers, status, code }) => {
    const response = await POST(request(body, headers));

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code } });
    expect(open).not.toHaveBeenCalled();
  });
});
