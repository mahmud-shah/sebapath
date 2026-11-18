import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStaffTest } from '@/features/staff-tests/services/save-staff-test';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-tests/services/save-staff-test', () => ({
  saveStaffTest: vi.fn(),
}));

vi.mock('@/features/staff-tests/services/load-staff-tests', () => ({
  loadStaffTests: vi.fn(),
}));

const save = vi.mocked(saveStaffTest);
const origin = 'http://localhost:3001';

const change = {
  hospitalId: '10000000-0000-4000-8000-000000000001',
  testId: null,
  departmentId: '20000000-0000-4000-8000-000000000001',
  roomId: null,
  paymentRoomId: null,
  slug: 'blood-test',
  nameBn: 'রক্ত পরীক্ষা',
  nameEn: 'Blood Test',
  explanationBn: 'রক্তের নমুনা নেওয়া হয়।',
  explanationEn: 'A blood sample is taken.',
  operatingHoursBn: null,
  operatingHoursEn: null,
  sampleCollectionHoursBn: null,
  sampleCollectionHoursEn: null,
  reportDeliveryBn: null,
  reportDeliveryEn: null,
  fastingRequired: null,
  tokenRequired: null,
  appointmentRequired: null,
  costType: null,
  costAmount: null,
  priceSource: null,
  priceVerified: false,
  isActive: true,
  expectedRevision: null,
};

const test = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: change.hospitalId,
  department_id: change.departmentId,
  room_id: null,
  payment_room_id: null,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  explanation_bn: change.explanationBn,
  explanation_en: change.explanationEn,
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  is_active: true,
  revision: 0,
};

function request(body: string = JSON.stringify(change), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/tests`, {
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

function longChange(character: string) {
  return {
    ...change,
    nameBn: character.repeat(240),
    nameEn: character.repeat(240),
    explanationBn: character.repeat(3000),
    explanationEn: character.repeat(3000),
    operatingHoursBn: character.repeat(500),
    operatingHoursEn: character.repeat(500),
    sampleCollectionHoursBn: character.repeat(500),
    sampleCollectionHoursEn: character.repeat(500),
    reportDeliveryBn: character.repeat(1000),
    reportDeliveryEn: character.repeat(1000),
    costType: 'paid',
    costAmount: 99_999_999.99,
    priceSource: character.repeat(1000),
    priceVerified: true,
  };
}

describe('POST /api/staff/tests', () => {
  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ status: 'saved', data: test });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the saved test without caching', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: test });
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        getAll: expect.any(Function),
        setAll: expect.any(Function),
      }),
      change,
    );
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });

  it('passes normalized text to the service', async () => {
    await POST(
      request(
        JSON.stringify({
          ...change,
          nameEn: '  Blood Test  ',
          explanationEn: '  A blood sample is taken.  ',
        }),
      ),
    );

    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    ['invalid', 400, 'INVALID_TEST_CHANGE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['conflict', 409, 'TEST_CHANGE_CONFLICT'],
    ['slug-conflict', 409, 'TEST_SLUG_CONFLICT'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['department-not-found', 404, 'DEPARTMENT_NOT_FOUND'],
    ['room-not-found', 404, 'ROOM_NOT_FOUND'],
    ['test-not-found', 404, 'TEST_NOT_FOUND'],
    ['revision-limit', 422, 'TEST_REVISION_LIMIT'],
    ['unavailable', 503, 'TEST_SAVE_UNAVAILABLE'],
    ['outcome-unknown', 503, 'TEST_SAVE_OUTCOME_UNKNOWN'],
  ] as const)('maps %s to HTTP %s', async (status, httpStatus, code) => {
    save.mockResolvedValue({ status });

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
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('rejects a missing content type', async () => {
    const input = request();
    input.headers.delete('Content-Type');

    const response = await POST(input);

    expect(response.status).toBe(415);
    expect(save).not.toHaveBeenCalled();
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
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('enforces the test byte limit despite an understated content-length', async () => {
    const response = await POST(
      request(' '.repeat(staffApiConfig.testMutationMaxBodyBytes + 1), {
        'Content-Length': '1',
      }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('counts UTF-8 bytes rather than JavaScript string length', async () => {
    const body = JSON.stringify({
      ...change,
      explanationBn: 'ক'.repeat(Math.floor(staffApiConfig.testMutationMaxBodyBytes / 2)),
    });

    expect(body.length).toBeLessThan(staffApiConfig.testMutationMaxBodyBytes);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.testMutationMaxBodyBytes,
    );

    const response = await POST(request(body));

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts a valid JSON body exactly at the byte limit', async () => {
    const json = JSON.stringify(change);
    const remaining =
      staffApiConfig.testMutationMaxBodyBytes - new TextEncoder().encode(json).byteLength;
    const body = json + ' '.repeat(remaining);

    expect(new TextEncoder().encode(body).byteLength).toBe(staffApiConfig.testMutationMaxBodyBytes);
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it('accepts maximum-length Bangla text and a verified price', async () => {
    const input = longChange('ক');
    const body = JSON.stringify(input);

    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.mutationMaxBodyBytes,
    );
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(
      staffApiConfig.testMutationMaxBodyBytes,
    );

    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), input);
  });

  it('accepts maximum-length Unicode fields encoded as JSON escapes', async () => {
    const input = longChange('😀');
    const body = JSON.stringify(input).replace(
      /[\u0080-\uffff]/g,
      (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
    );

    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(
      staffApiConfig.testMutationMaxBodyBytes,
    );

    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), input);
  });

  it.each([
    null,
    [],
    {},
    { ...change, role: 'super-admin' },
    { ...change, expectedRevision: 0 },
    { ...change, reportDeliveryBn: 'পরের দিন' },
    { ...change, costType: 'free', costAmount: 10 },
    { ...change, priceVerified: true },
    { ...change, priceVerifiedAt: '2026-01-01T00:00:00Z' },
    { ...change, explanationBn: 'ক'.repeat(3001) },
  ])('rejects invalid request shapes before saving', async (input) => {
    const response = await POST(request(JSON.stringify(input)));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_TEST_CHANGE' },
    });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('makes request cookies available to the service', async () => {
    save.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);
      return { status: 'saved', data: test };
    });

    await POST(request(undefined, { Cookie: 'staff-session=existing' }));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('forwards refreshed cookie chunks and enforces private headers', async () => {
    save.mockImplementation(async (cookies) => {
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

      return { status: 'saved', data: test };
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
    save.mockImplementation(async (cookies) => {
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
    expect(await response.json()).toEqual({
      error: { code: 'TEST_SAVE_OUTCOME_UNKNOWN' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
