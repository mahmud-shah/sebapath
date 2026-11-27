import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStaffReportStatus } from '@/features/staff-reports/services/save-staff-report-status';
import type { SavedStaffReport } from '@/features/staff-reports/types/staff-reports';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-reports/services/save-staff-report-status', () => ({
  saveStaffReportStatus: vi.fn(),
}));

vi.mock('@/features/staff-reports/services/load-staff-reports', () => ({
  loadStaffReports: vi.fn(),
}));

const save = vi.mocked(saveStaffReportStatus);
const origin = 'http://localhost:3001';
const change = {
  hospitalId: '10000000-0000-4000-8000-00000000000a',
  reportId: '30000000-0000-4000-8000-00000000000a',
  status: 'reviewed',
  expectedRevision: 0,
};
const saved: SavedStaffReport = {
  report_id: change.reportId,
  hospital_id: change.hospitalId,
  status: 'reviewed',
  revision: 1,
};

function request(body: string = JSON.stringify(change), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/broker-reports`, {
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

describe('POST /api/staff/broker-reports', () => {
  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ status: 'saved', data: saved });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the saved status without caching', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: saved });
    expect(save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
      change,
    );
    expectPrivate(response);
  });

  it('passes normalized IDs to the service', async () => {
    await POST(
      request(
        JSON.stringify({
          ...change,
          hospitalId: change.hospitalId.toUpperCase(),
          reportId: change.reportId.toUpperCase(),
        }),
      ),
    );

    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    ['invalid', 400, 'INVALID_REPORT_CHANGE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['conflict', 409, 'REPORT_CHANGE_CONFLICT'],
    ['report-not-found', 404, 'REPORT_NOT_FOUND'],
    ['revision-limit', 422, 'REPORT_REVISION_LIMIT'],
    ['unavailable', 503, 'REPORT_CHANGE_UNAVAILABLE'],
    ['outcome-unknown', 503, 'REPORT_CHANGE_OUTCOME_UNKNOWN'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    save.mockResolvedValue({ status });

    const response = await POST(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
    expectPrivate(response);
  });

  it.each(['https://example.invalid', 'null', 'http://localhost:3002'])(
    'rejects origin %s',
    async (value) => {
      const response = await POST(request('{', { Origin: value }));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: { code: 'INVALID_REQUEST_ORIGIN' } });
      expect(save).not.toHaveBeenCalled();
      expectPrivate(response);
    },
  );

  it('rejects a missing origin', async () => {
    const input = request();
    input.headers.delete('Origin');

    const response = await POST(input);

    expect(response.status).toBe(403);
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it.each(['cross-site', 'same-site', 'none'])('rejects fetch-site %s', async (value) => {
    const response = await POST(request(undefined, { 'Sec-Fetch-Site': value }));

    expect(response.status).toBe(403);
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts an absent fetch-site header when the origin matches', async () => {
    const input = request();
    input.headers.delete('Sec-Fetch-Site');

    expect((await POST(input)).status).toBe(200);
  });

  it('rejects unsupported content types', async () => {
    const response = await POST(request(undefined, { 'Content-Type': 'text/plain' }));

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: { code: 'UNSUPPORTED_MEDIA_TYPE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it.each(['{', ''])('rejects malformed or empty JSON', async (body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_JSON' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('enforces the byte limit even if content-length understates the body', async () => {
    const response = await POST(
      request(' '.repeat(staffApiConfig.mutationMaxBodyBytes + 1), { 'Content-Length': '1' }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts a valid JSON body exactly at the byte limit', async () => {
    const json = JSON.stringify(change);
    const body = json + ' '.repeat(staffApiConfig.mutationMaxBodyBytes - json.length);

    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    null,
    [],
    {},
    { ...change, status: 'open' },
    { ...change, expectedRevision: null },
    { ...change, expectedRevision: -1 },
    { ...change, reportId: 'invalid' },
    { ...change, role: 'super-admin' },
  ])('rejects invalid request shapes before saving: %j', async (input) => {
    const response = await POST(request(JSON.stringify(input)));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_REPORT_CHANGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('makes request cookies available to the service', async () => {
    save.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);

      return { status: 'saved', data: saved };
    });

    await POST(request(undefined, { Cookie: 'staff-session=existing' }));

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('preserves cookie deletion when authentication fails', async () => {
    save.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [{ name: 'staff-session', value: '', options: { path: '/', maxAge: 0 } }],
        { Location: 'https://example.invalid' },
      );

      return { status: 'signed-out' };
    });

    const response = await POST(request());

    expect(response.status).toBe(401);
    expect(response.cookies.get('staff-session')).toMatchObject({ value: '', maxAge: 0 });
    expect(response.headers.get('Location')).toBeNull();
    expectPrivate(response);
  });

  it('preserves pending cookies and hides details if the service throws', async () => {
    save.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [{ name: 'staff-session', value: 'refreshed', options: { path: '/' } }],
        {},
      );

      throw new Error('Private database or credential detail');
    });

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'REPORT_CHANGE_OUTCOME_UNKNOWN' } });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
