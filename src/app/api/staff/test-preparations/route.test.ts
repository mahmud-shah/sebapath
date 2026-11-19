import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStaffTestPreparations } from '@/features/staff-tests/services/save-staff-test-preparations';
import type { SavedTestPreparations } from '@/features/staff-tests/types/staff-test-preparations';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-tests/services/save-staff-test-preparations', () => ({
  saveStaffTestPreparations: vi.fn(),
}));

vi.mock('@/features/staff-tests/services/load-staff-test-preparations', () => ({
  loadStaffTestPreparations: vi.fn(),
}));

const save = vi.mocked(saveStaffTestPreparations);
const origin = 'http://localhost:3001';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const stepId = '50000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  testId,
  expectedPreparations: [
    { preparationId: stepId, instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
  preparations: [
    { instructionBn: 'সকালে আসুন', instructionEn: 'Come in the morning' },
    { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
};

const saved: SavedTestPreparations = {
  hospital_id: hospitalId,
  test_id: testId,
  preparations: [
    {
      preparation_id: '50000000-0000-4000-8000-000000000002',
      instruction_bn: 'সকালে আসুন',
      instruction_en: 'Come in the morning',
    },
    { preparation_id: stepId, instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
  ],
};

function request(body: string = JSON.stringify(change), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/test-preparations`, {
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
  const text = character.repeat(1500);

  return {
    ...change,
    expectedPreparations: Array.from({ length: 20 }, (_, index) => ({
      preparationId: `50000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      instructionBn: text,
      instructionEn: text,
    })),
    preparations: Array.from({ length: 20 }, () => ({ instructionBn: text, instructionEn: text })),
  };
}

describe('POST /api/staff/test-preparations', () => {
  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ status: 'saved', data: saved });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the saved steps without caching', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: saved });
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
          preparations: [
            { instructionBn: '  সকালে আসুন  ', instructionEn: ' Come in the morning ' },
            { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
          ],
        }),
      ),
    );

    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    ['invalid', 400, 'INVALID_TEST_PREPARATIONS_CHANGE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['conflict', 409, 'TEST_PREPARATIONS_CHANGE_CONFLICT'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['test-not-found', 404, 'TEST_NOT_FOUND'],
    ['unavailable', 503, 'TEST_PREPARATIONS_SAVE_UNAVAILABLE'],
    ['outcome-unknown', 503, 'TEST_PREPARATIONS_SAVE_OUTCOME_UNKNOWN'],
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

  it('enforces the preparation byte limit despite an understated content-length', async () => {
    const response = await POST(
      request(' '.repeat(staffApiConfig.testPreparationMutationMaxBodyBytes + 1), {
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
      preparations: [
        {
          instructionBn: 'ক'.repeat(
            Math.floor(staffApiConfig.testPreparationMutationMaxBodyBytes / 2),
          ),
          instructionEn: 'x',
        },
      ],
    });

    expect(body.length).toBeLessThan(staffApiConfig.testPreparationMutationMaxBodyBytes);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.testPreparationMutationMaxBodyBytes,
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
      staffApiConfig.testPreparationMutationMaxBodyBytes -
      new TextEncoder().encode(json).byteLength;
    const body = json + ' '.repeat(remaining);

    expect(new TextEncoder().encode(body).byteLength).toBe(
      staffApiConfig.testPreparationMutationMaxBodyBytes,
    );
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it('accepts the maximum number of maximum-length Bangla steps', async () => {
    const input = longChange('ক');
    const body = JSON.stringify(input);

    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.mutationMaxBodyBytes,
    );
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(
      staffApiConfig.testPreparationMutationMaxBodyBytes,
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
      staffApiConfig.testPreparationMutationMaxBodyBytes,
    );

    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), input);
  });

  it.each([
    null,
    [],
    {},
    { ...change, role: 'super-admin' },
    { ...change, expectedPreparations: undefined },
    { ...change, testId: 'invalid' },
    { ...change, preparations: [{ instructionBn: 'সকালে আসুন', instructionEn: ' ' }] },
    { ...change, preparations: [{ instructionBn: 'অ'.repeat(1501), instructionEn: 'x' }] },
    {
      ...change,
      expectedPreparations: [{ preparationId: 'invalid', instructionBn: 'x', instructionEn: 'x' }],
    },
  ])('rejects invalid request shapes before saving', async (input) => {
    const response = await POST(request(JSON.stringify(input)));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_TEST_PREPARATIONS_CHANGE' },
    });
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

      return { status: 'saved', data: saved };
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
      error: { code: 'TEST_PREPARATIONS_SAVE_OUTCOME_UNKNOWN' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
