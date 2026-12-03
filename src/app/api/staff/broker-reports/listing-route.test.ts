import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStaffReports } from '@/features/staff-reports/services/load-staff-reports';
import { saveStaffReportStatus } from '@/features/staff-reports/services/save-staff-report-status';
import type { StaffReportsData } from '@/features/staff-reports/types/staff-reports';

import { dynamic, GET } from './route';

vi.mock('@/features/staff-reports/services/load-staff-reports', () => ({
  loadStaffReports: vi.fn(),
}));

vi.mock('@/features/staff-reports/services/save-staff-report-status', () => ({
  saveStaffReportStatus: vi.fn(),
}));

const load = vi.mocked(loadStaffReports);
const save = vi.mocked(saveStaffReportStatus);
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const reportId = '30000000-0000-4000-8000-00000000000a';
const createdAt = '2026-11-27T11:00:00.123456+06:00';
const encodedTime = encodeURIComponent(createdAt);
const firstPage = `hospitalId=${hospitalId}&status=new`;

const data: StaffReportsData = {
  user_id: '98000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  reports: [
    {
      report_id: reportId,
      room_id: null,
      room_name_bn: null,
      room_name_en: null,
      room_number: null,
      place: null,
      category: 'overcharging',
      status: 'new',
      created_at: '2026-11-27T04:15:00+00:00',
      revision: 0,
    },
  ],
  has_more: false,
  counts: { new: 1, reviewed: 0, closed: 0 },
};

function request(query = firstPage, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3001/api/staff/broker-reports?${query}`, {
    method: 'GET',
    headers,
  });
}

function expectPrivate(response: NextResponse) {
  expect(response.headers.get('Cache-Control')).toBe(
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  expect(response.headers.get('Expires')).toBe('0');
  expect(response.headers.get('Pragma')).toBe('no-cache');
  expect(response.headers.get('Vary')).toBe('Cookie');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
}

describe('GET /api/staff/broker-reports', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    load.mockResolvedValue({ status: 'resolved', data });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the first page without caching or calling the save service', async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data });
    expect(load).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      { hospitalId, status: 'new', before: null },
    );
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('passes a normalized cursor in any parameter order', async () => {
    await GET(
      request(
        `beforeReportId=${reportId.toUpperCase()}&status=closed&beforeCreatedAt=${encodedTime}&hospitalId=${hospitalId.toUpperCase()}`,
      ),
    );

    expect(load).toHaveBeenCalledWith(expect.any(Object), {
      hospitalId,
      status: 'closed',
      before: { createdAt, reportId },
    });
  });

  it.each([
    '',
    `hospitalId=${hospitalId}`,
    'status=new',
    `hospitalId=invalid&status=new`,
    `hospitalId=${hospitalId}&status=open`,
    `hospitalId=${hospitalId}&status=`,
    `${firstPage}&status=new`,
    `${firstPage}&hospitalId=${hospitalId}`,
    `${firstPage}&limit=100`,
    `${firstPage}&beforeCreatedAt=${encodedTime}`,
    `${firstPage}&beforeReportId=${reportId}`,
    `${firstPage}&beforeCreatedAt=&beforeReportId=${reportId}`,
    `${firstPage}&beforeCreatedAt=${encodedTime}&beforeReportId=invalid`,
    `${firstPage}&beforeCreatedAt=2026-11-27T11:00:00+06:00&beforeReportId=${reportId}`,
    `${firstPage}&beforeCreatedAt=${encodedTime}&beforeReportId=${reportId}&beforeReportId=${reportId}`,
    `HospitalId=${hospitalId}&status=new`,
    `hospitalId=${hospitalId}&Status=new`,
  ])('rejects invalid query parameters: %s', async (query) => {
    const response = await GET(request(query));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_REPORT_QUERY' } });
    expect(load).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it.each([
    ['invalid', 400, 'INVALID_REPORT_QUERY'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['unavailable', 503, 'STAFF_REPORTS_UNAVAILABLE'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    load.mockResolvedValue({ status });

    const response = await GET(request());

    expect(response.status).toBe(httpStatus);
    expect(await response.json()).toEqual({ error: { code } });
    expectPrivate(response);
  });

  it('makes request cookies available to the loader', async () => {
    load.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);

      return { status: 'resolved', data };
    });

    await GET(request(undefined, { Cookie: 'staff-session=existing' }));

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('forwards refreshed cookies and preserves their options', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: 'refreshed',
            options: { path: '/', httpOnly: true, secure: true, sameSite: 'lax' },
          },
        ],
        { Location: 'https://example.invalid' },
      );

      return { status: 'resolved', data };
    });

    const response = await GET(request());

    expect(response.cookies.get('staff-session')).toMatchObject({
      value: 'refreshed',
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
    expect(response.headers.get('Location')).toBeNull();
    expectPrivate(response);
  });

  it('preserves pending cookies and hides details when the loader throws', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [{ name: 'staff-session', value: 'refreshed', options: { path: '/' } }],
        {},
      );

      throw new Error('Private database details');
    });

    const response = await GET(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'STAFF_REPORTS_UNAVAILABLE' } });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expectPrivate(response);
  });
});
