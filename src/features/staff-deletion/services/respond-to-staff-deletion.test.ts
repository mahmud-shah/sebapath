import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { deleteStaffRecord } from './delete-staff-record';
import { respondToStaffDeletion } from './respond-to-staff-deletion';

vi.mock('server-only', () => ({}));

vi.mock('./delete-staff-record', () => ({
  deleteStaffRecord: vi.fn(),
}));

const remove = vi.mocked(deleteStaffRecord);
const origin = 'http://localhost:3001';
const input = {
  hospitalId: '10000000-0000-4000-8000-00000000000a',
  recordId: '20000000-0000-4000-8000-00000000000b',
  expectedRevision: 2,
};

function request(body: string = JSON.stringify(input), headers: Record<string, string> = {}) {
  return new NextRequest(`${origin}${staffApiConfig.deletionPaths.room}`, {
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

describe('respondToStaffDeletion', () => {
  beforeEach(() => {
    remove.mockReset();
    remove.mockResolvedValue({ status: 'deleted' });
  });

  it('deletes the record without caching', async () => {
    const response = await respondToStaffDeletion(request(), 'room');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { status: 'deleted' } });
    expect(remove).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
      'room',
      input,
    );
    expect(response.headers.get('Cache-Control')).toBe(
      'private, no-cache, no-store, must-revalidate, max-age=0',
    );
    expect(response.headers.get('Vary')).toBe('Cookie, Origin, Sec-Fetch-Site');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('returns what still uses the record', async () => {
    remove.mockResolvedValue({ status: 'in-use', usage: { tests: 4, notices: 1 } });

    const response = await respondToStaffDeletion(request(), 'room');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { status: 'in-use', usage: { tests: 4, notices: 1 } },
    });
  });

  it('keeps refreshed session cookies', async () => {
    remove.mockImplementation(async (cookies) => {
      cookies.setAll([{ name: 'sb-session', value: 'fresh', options: { path: '/' } }], {});
      return { status: 'deleted' };
    });

    const response = await respondToStaffDeletion(request(), 'notice');

    expect(response.cookies.get('sb-session')?.value).toBe('fresh');
  });

  it.each([
    ['invalid', 400, 'INVALID_STAFF_DELETION'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'SUPER_ADMIN_REQUIRED'],
    ['not-found', 404, 'STAFF_RECORD_NOT_FOUND'],
    ['conflict', 409, 'STAFF_RECORD_CHANGED'],
    ['unavailable', 503, 'STAFF_DELETION_UNAVAILABLE'],
    ['outcome-unknown', 503, 'STAFF_DELETION_OUTCOME_UNKNOWN'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    remove.mockResolvedValue({ status });

    const response = await respondToStaffDeletion(request(), 'test');

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
  });

  it('reports a thrown failure as an unknown outcome', async () => {
    remove.mockRejectedValue(new Error('boom'));

    expect(await (await respondToStaffDeletion(request(), 'test')).json()).toEqual({
      error: { code: 'STAFF_DELETION_OUTCOME_UNKNOWN' },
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
      name: 'a missing origin',
      body: undefined,
      headers: { Origin: '' },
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
      body: ' '.repeat(staffApiConfig.mutationMaxBodyBytes + 1),
      headers: {},
      status: 413,
      code: 'BODY_TOO_LARGE',
    },
  ])('rejects $name before deleting', async ({ body, headers, status, code }) => {
    const response = await respondToStaffDeletion(request(body, headers), 'room');

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code } });
    expect(remove).not.toHaveBeenCalled();
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});
