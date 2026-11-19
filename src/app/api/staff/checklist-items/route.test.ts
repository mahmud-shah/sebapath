import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStaffChecklistItem } from '@/features/staff-checklist-items/services/save-staff-checklist-item';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-checklist-items/services/save-staff-checklist-item', () => ({
  saveStaffChecklistItem: vi.fn(),
}));

vi.mock('@/features/staff-checklist-items/services/load-staff-checklist-items', () => ({
  loadStaffChecklistItems: vi.fn(),
}));

const save = vi.mocked(saveStaffChecklistItem);
const origin = 'http://localhost:3001';
const change = {
  hospitalId: '10000000-0000-4000-8000-000000000001',
  itemId: null,
  slug: 'previous-reports',
  nameBn: 'আগের রিপোর্ট',
  nameEn: 'Previous reports',
  descriptionBn: null,
  descriptionEn: null,
  isActive: true,
  expectedRevision: null,
};
const item = {
  item_id: 'a2000000-0000-4000-8000-000000000001',
  hospital_id: change.hospitalId,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 0,
};

function longChange(character: string) {
  return {
    ...change,
    itemId: 'a2000000-0000-4000-8000-000000000001',
    slug: 'a'.repeat(120),
    nameBn: character.repeat(240),
    nameEn: character.repeat(240),
    descriptionBn: character.repeat(1000),
    descriptionEn: character.repeat(1000),
    expectedRevision: Number.MAX_SAFE_INTEGER,
  };
}

function request(body: string = JSON.stringify(change), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/checklist-items`, {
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

describe('POST /api/staff/checklist-items', () => {
  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ status: 'saved', data: item });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the saved item without caching', async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: item });
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
      change,
    );
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });

  it('passes normalized names to the service', async () => {
    await POST(request(JSON.stringify({ ...change, nameEn: '  Previous reports  ' })));
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    ['invalid', 400, 'INVALID_CHECKLIST_ITEM_CHANGE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['conflict', 409, 'CHECKLIST_ITEM_CHANGE_CONFLICT'],
    ['slug-conflict', 409, 'CHECKLIST_ITEM_SLUG_CONFLICT'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['checklist-item-not-found', 404, 'CHECKLIST_ITEM_NOT_FOUND'],
    ['revision-limit', 422, 'CHECKLIST_ITEM_REVISION_LIMIT'],
    ['unavailable', 503, 'CHECKLIST_ITEM_SAVE_UNAVAILABLE'],
    ['outcome-unknown', 503, 'CHECKLIST_ITEM_SAVE_OUTCOME_UNKNOWN'],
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

  it('enforces the byte limit even if content-length understates the body', async () => {
    const response = await POST(
      request(' '.repeat(staffApiConfig.checklistItemMutationMaxBodyBytes + 1), {
        'Content-Length': '1',
      }),
    );
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts maximum-length Bangla names and descriptions', async () => {
    const input = longChange('ক');
    const body = JSON.stringify(input);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.mutationMaxBodyBytes,
    );
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(
      staffApiConfig.checklistItemMutationMaxBodyBytes,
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
      staffApiConfig.checklistItemMutationMaxBodyBytes,
    );
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), input);
  });

  it('accepts a valid JSON body exactly at the byte limit', async () => {
    const json = JSON.stringify(change);
    const remaining =
      staffApiConfig.checklistItemMutationMaxBodyBytes - new TextEncoder().encode(json).byteLength;
    const body = json + ' '.repeat(remaining);
    expect(new TextEncoder().encode(body).byteLength).toBe(
      staffApiConfig.checklistItemMutationMaxBodyBytes,
    );
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([null, [], {}, { ...change, role: 'super-admin' }, { ...change, expectedRevision: 0 }])(
    'rejects invalid request shapes before saving',
    async (input) => {
      const response = await POST(request(JSON.stringify(input)));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code: 'INVALID_CHECKLIST_ITEM_CHANGE' } });
      expect(save).not.toHaveBeenCalled();
      expectPrivate(response);
    },
  );

  it('makes request cookies available to the service', async () => {
    save.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);
      return { status: 'saved', data: item };
    });
    await POST(request(undefined, { Cookie: 'staff-session=existing' }));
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
          { name: 'staff-session.1', value: 'second', options: { path: '/', maxAge: 3600 } },
        ],
        { 'Cache-Control': 'public, max-age=3600', Location: 'https://example.invalid' },
      );
      expect(await cookies.getAll()).toEqual(
        expect.arrayContaining([
          { name: 'staff-session.0', value: 'first' },
          { name: 'staff-session.1', value: 'second' },
        ]),
      );
      return { status: 'saved', data: item };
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
    expect(response.cookies.get('staff-session')).toMatchObject({ value: '', maxAge: 0 });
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
      error: { code: 'CHECKLIST_ITEM_SAVE_OUTCOME_UNKNOWN' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
