import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStaffTests } from '@/features/staff-tests/services/load-staff-tests';
import { saveStaffTest } from '@/features/staff-tests/services/save-staff-test';
import type { StaffTestsResponse } from '@/features/staff-tests/types/staff-tests-result';

import { dynamic, GET } from './route';

vi.mock('@/features/staff-tests/services/load-staff-tests', () => ({
  loadStaffTests: vi.fn(),
}));

vi.mock('@/features/staff-tests/services/save-staff-test', () => ({
  saveStaffTest: vi.fn(),
}));

const load = vi.mocked(loadStaffTests);
const save = vi.mocked(saveStaffTest);
const hospitalId = '10000000-0000-4000-8000-00000000000a';

const data: StaffTestsResponse = {
  user_id: '98000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  tests: [
    {
      test_id: '40000000-0000-4000-8000-00000000000a',
      hospital_id: hospitalId,
      department_id: '20000000-0000-4000-8000-00000000000a',
      room_id: '30000000-0000-4000-8000-00000000000a',
      payment_room_id: null,
      slug: 'blood-test',
      name_bn: 'রক্ত পরীক্ষা',
      name_en: 'Blood Test',
      explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
      explanation_en: 'A blood sample is taken.',
      operating_hours_bn: null,
      operating_hours_en: null,
      sample_collection_hours_bn: null,
      sample_collection_hours_en: null,
      report_delivery_bn: null,
      report_delivery_en: null,
      fasting_required: true,
      token_required: null,
      appointment_required: null,
      cost_type: 'paid',
      cost_amount: 150,
      price_source: 'Fee list',
      price_verified_at: '2026-01-01T00:00:00.123456+00:00',
      is_active: false,
      revision: 3,
    },
  ],
};

function request(query = `hospitalId=${hospitalId}`, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3001/api/staff/tests?${query}`, {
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

describe('GET /api/staff/tests', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    load.mockResolvedValue({ status: 'resolved', data });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns validated data without caching or calling the save service', async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data });
    expect(load).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      { hospitalId },
    );
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('normalizes the hospital UUID', async () => {
    await GET(request(`hospitalId=${hospitalId.toUpperCase()}`));

    expect(load).toHaveBeenCalledWith(expect.any(Object), { hospitalId });
  });

  it('returns an empty authorized list', async () => {
    const emptyData = { ...data, tests: [] };
    load.mockResolvedValue({ status: 'resolved', data: emptyData });

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: emptyData });
    expectPrivate(response);
  });

  it.each([
    '',
    'hospitalId=',
    'hospitalId=invalid',
    `hospitalId=${hospitalId}&hospitalId=${hospitalId}`,
    `hospitalId=${hospitalId}&hospitalId=invalid`,
    `hospitalId=${hospitalId}&role=super-admin`,
    `hospitalId=${hospitalId}&userId=${data.user_id}`,
    `HospitalId=${hospitalId}`,
    `hospitalId=${hospitalId}%20`,
  ])('rejects invalid query parameters: %s', async (query) => {
    const response = await GET(request(query));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_HOSPITAL_ID' },
    });
    expect(load).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it.each([
    ['invalid', 400, 'INVALID_HOSPITAL_ID'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['unavailable', 503, 'STAFF_TESTS_UNAVAILABLE'],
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

  it('forwards refreshed cookie chunks and preserves their options', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session.0',
            value: 'first',
            options: {
              path: '/',
              httpOnly: true,
              secure: true,
              sameSite: 'lax',
            },
          },
          {
            name: 'staff-session.1',
            value: 'second',
            options: { path: '/', maxAge: 3600 },
          },
        ],
        {
          'Cache-Control': 'public, max-age=3600',
          Location: 'https://example.invalid',
        },
      );

      expect(await cookies.getAll()).toEqual(
        expect.arrayContaining([
          { name: 'staff-session.0', value: 'first' },
          { name: 'staff-session.1', value: 'second' },
        ]),
      );

      return { status: 'resolved', data };
    });

    const response = await GET(request());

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

  it('preserves cookie deletion on authentication failure', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: '',
            options: { path: '/', maxAge: 0 },
          },
        ],
        {},
      );

      return { status: 'signed-out' };
    });

    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(response.cookies.get('staff-session')).toMatchObject({
      value: '',
      path: '/',
      maxAge: 0,
    });
    expectPrivate(response);
  });

  it('preserves pending cookies and hides details when the loader throws', async () => {
    load.mockImplementation(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'staff-session',
            value: 'refreshed',
            options: { path: '/' },
          },
        ],
        {},
      );

      throw new Error('Private database details');
    });

    const response = await GET(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'STAFF_TESTS_UNAVAILABLE' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(load).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
