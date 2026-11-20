import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStaffTestChecklistItems } from '@/features/staff-tests/services/save-staff-test-checklist-items';
import type { SavedTestChecklistItems } from '@/features/staff-tests/types/staff-test-checklist-items';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-tests/services/save-staff-test-checklist-items', () => ({
  saveStaffTestChecklistItems: vi.fn(),
}));

vi.mock('@/features/staff-tests/services/load-staff-test-checklist-items', () => ({
  loadStaffTestChecklistItems: vi.fn(),
}));

const save = vi.mocked(saveStaffTestChecklistItems);
const origin = 'http://localhost:3001';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const cardId = '60000000-0000-4000-8000-000000000001';
const slipId = '60000000-0000-4000-8000-000000000002';

const change = {
  hospitalId,
  testId,
  expectedItemIds: [cardId],
  itemIds: [slipId, cardId],
};

const saved: SavedTestChecklistItems = {
  hospital_id: hospitalId,
  test_id: testId,
  item_ids: [cardId, slipId],
};

function request(body: string = JSON.stringify(change), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/test-checklist-items`, {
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

function itemIds(prefix: string) {
  return Array.from(
    { length: 50 },
    (_, index) => `${prefix}000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  );
}

function maximumChange() {
  return { ...change, expectedItemIds: itemIds('b6'), itemIds: itemIds('c6') };
}

describe('POST /api/staff/test-checklist-items', () => {
  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ status: 'saved', data: saved });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the saved items without caching', async () => {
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

  it('passes normalized IDs to the service', async () => {
    await POST(
      request(
        JSON.stringify({
          ...change,
          expectedItemIds: [cardId.toUpperCase()],
          itemIds: [slipId.toUpperCase(), cardId],
        }),
      ),
    );

    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    ['invalid', 400, 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['conflict', 409, 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['test-not-found', 404, 'TEST_NOT_FOUND'],
    ['checklist-item-not-found', 404, 'CHECKLIST_ITEM_NOT_FOUND'],
    ['unavailable', 503, 'TEST_CHECKLIST_ITEMS_SAVE_UNAVAILABLE'],
    ['outcome-unknown', 503, 'TEST_CHECKLIST_ITEMS_SAVE_OUTCOME_UNKNOWN'],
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

  it('enforces the byte limit despite an understated content-length', async () => {
    const response = await POST(
      request(' '.repeat(staffApiConfig.testChecklistItemMutationMaxBodyBytes + 1), {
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
      note: 'ক'.repeat(Math.floor(staffApiConfig.testChecklistItemMutationMaxBodyBytes / 2)),
    });

    expect(body.length).toBeLessThan(staffApiConfig.testChecklistItemMutationMaxBodyBytes);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.testChecklistItemMutationMaxBodyBytes,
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
      staffApiConfig.testChecklistItemMutationMaxBodyBytes -
      new TextEncoder().encode(json).byteLength;
    const body = json + ' '.repeat(remaining);

    expect(new TextEncoder().encode(body).byteLength).toBe(
      staffApiConfig.testChecklistItemMutationMaxBodyBytes,
    );
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it('accepts the largest valid change', async () => {
    const input = maximumChange();
    const body = JSON.stringify(input);

    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.mutationMaxBodyBytes,
    );
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(
      staffApiConfig.testChecklistItemMutationMaxBodyBytes,
    );

    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), input);
  });

  it.each([
    null,
    [],
    {},
    { ...change, role: 'super-admin' },
    { ...change, expectedItemIds: undefined },
    { ...change, testId: 'invalid' },
    { ...change, itemIds: [cardId, cardId.toUpperCase()] },
    { ...change, itemIds: [...itemIds('c6'), cardId] },
    { ...change, expectedItemIds: ['invalid'] },
  ])('rejects invalid request shapes before saving', async (input) => {
    const response = await POST(request(JSON.stringify(input)));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE' },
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
      error: { code: 'TEST_CHECKLIST_ITEMS_SAVE_OUTCOME_UNKNOWN' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
