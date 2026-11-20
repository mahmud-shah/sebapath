import { NextRequest, type NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStaffNotice } from '@/features/staff-notices/services/save-staff-notice';
import type { StaffNotice } from '@/features/staff-notices/types/staff-notice';
import { staffApiConfig } from '@/shared/config/staff-api';

import { dynamic, POST } from './route';

vi.mock('@/features/staff-notices/services/save-staff-notice', () => ({
  saveStaffNotice: vi.fn(),
}));

vi.mock('@/features/staff-notices/services/load-staff-notices', () => ({
  loadStaffNotices: vi.fn(),
}));

const save = vi.mocked(saveStaffNotice);
const origin = 'http://localhost:3001';
const change = {
  hospitalId: '10000000-0000-4000-8000-000000000001',
  noticeId: null,
  testId: null,
  roomId: null,
  titleBn: 'এক্স-রে বন্ধ',
  titleEn: 'X-ray closed',
  messageBn: 'মেশিন মেরামত চলছে।',
  messageEn: 'The machine is under repair.',
  noticeType: 'service_unavailable',
  startsAt: null,
  endsAt: null,
  isActive: true,
  expectedRevision: null,
};
const notice: StaffNotice = {
  notice_id: 'a2000000-0000-4000-8000-000000000001',
  hospital_id: change.hospitalId,
  test_id: null,
  room_id: null,
  title_bn: change.titleBn,
  title_en: change.titleEn,
  message_bn: change.messageBn,
  message_en: change.messageEn,
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00+00:00',
  ends_at: null,
  is_active: true,
  revision: 0,
};

function longChange(character: string) {
  return {
    ...change,
    noticeId: 'a2000000-0000-4000-8000-000000000001',
    testId: '40000000-0000-4000-8000-000000000001',
    roomId: '30000000-0000-4000-8000-000000000001',
    titleBn: character.repeat(240),
    titleEn: character.repeat(240),
    messageBn: character.repeat(3000),
    messageEn: character.repeat(3000),
    startsAt: '2026-11-21T09:00:00.123456+06:00',
    endsAt: '2026-11-22T09:00:00.123456+06:00',
    expectedRevision: Number.MAX_SAFE_INTEGER,
  };
}

function request(body: string = JSON.stringify(change), overrides: Record<string, string> = {}) {
  return new NextRequest(`${origin}/api/staff/notices`, {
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

describe('POST /api/staff/notices', () => {
  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ status: 'saved', data: notice });
  });

  it('uses dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns the saved notice without caching', async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: notice });
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
      change,
    );
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });

  it('passes trimmed text to the service', async () => {
    await POST(request(JSON.stringify({ ...change, titleEn: '  X-ray closed  ' })));
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    ['invalid', 400, 'INVALID_NOTICE_CHANGE'],
    ['signed-out', 401, 'AUTHENTICATION_REQUIRED'],
    ['mfa-required', 403, 'MFA_REQUIRED'],
    ['account-unavailable', 403, 'STAFF_ACCOUNT_UNAVAILABLE'],
    ['forbidden', 403, 'HOSPITAL_ACCESS_REQUIRED'],
    ['conflict', 409, 'NOTICE_CHANGE_CONFLICT'],
    ['hospital-not-found', 404, 'HOSPITAL_NOT_FOUND'],
    ['notice-not-found', 404, 'NOTICE_NOT_FOUND'],
    ['test-not-found', 404, 'TEST_NOT_FOUND'],
    ['room-not-found', 404, 'ROOM_NOT_FOUND'],
    ['revision-limit', 422, 'NOTICE_REVISION_LIMIT'],
    ['unavailable', 503, 'NOTICE_SAVE_UNAVAILABLE'],
    ['outcome-unknown', 503, 'NOTICE_SAVE_OUTCOME_UNKNOWN'],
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
      request(' '.repeat(staffApiConfig.noticeMutationMaxBodyBytes + 1), {
        'Content-Length': '1',
      }),
    );
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: 'BODY_TOO_LARGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('accepts maximum-length Bangla titles and messages', async () => {
    const input = longChange('ক');
    const body = JSON.stringify(input);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(
      staffApiConfig.mutationMaxBodyBytes,
    );
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(
      staffApiConfig.noticeMutationMaxBodyBytes,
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
      staffApiConfig.noticeMutationMaxBodyBytes,
    );
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), input);
  });

  it('accepts a valid JSON body exactly at the byte limit', async () => {
    const json = JSON.stringify(change);
    const remaining =
      staffApiConfig.noticeMutationMaxBodyBytes - new TextEncoder().encode(json).byteLength;
    const body = json + ' '.repeat(remaining);
    expect(new TextEncoder().encode(body).byteLength).toBe(
      staffApiConfig.noticeMutationMaxBodyBytes,
    );
    expect((await POST(request(body))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.any(Object), change);
  });

  it.each([
    null,
    [],
    {},
    { ...change, role: 'super-admin' },
    { ...change, expectedRevision: 0 },
    { ...change, noticeType: 'holiday' },
    { ...change, startsAt: '2026-11-21T09:00', endsAt: null },
    {
      ...change,
      startsAt: '2026-11-22T09:00:00+06:00',
      endsAt: '2026-11-21T09:00:00+06:00',
    },
  ])('rejects invalid request shapes before saving', async (input) => {
    const response = await POST(request(JSON.stringify(input)));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'INVALID_NOTICE_CHANGE' } });
    expect(save).not.toHaveBeenCalled();
    expectPrivate(response);
  });

  it('makes request cookies available to the service', async () => {
    save.mockImplementation(async (cookies) => {
      expect(await cookies.getAll()).toEqual([{ name: 'staff-session', value: 'existing' }]);
      return { status: 'saved', data: notice };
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
      return { status: 'saved', data: notice };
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
      error: { code: 'NOTICE_SAVE_OUTCOME_UNKNOWN' },
    });
    expect(response.cookies.get('staff-session')?.value).toBe('refreshed');
    expect(save).toHaveBeenCalledTimes(1);
    expectPrivate(response);
  });
});
