import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffHospitalChange, StaffHospitalRecord } from '../types/staff-hospital-record';
import { sendStaffHospitalChange } from './send-staff-hospital-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';

const change: StaffHospitalChange = {
  hospitalId: null,
  slug: 'sylhet-osmani',
  nameBn: 'সিলেট ওসমানী',
  nameEn: 'Sylhet Osmani',
  helpline: null,
  helplineVerified: false,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  isDemo: true,
  isActive: false,
  expectedRevision: null,
};

const saved: StaffHospitalRecord = {
  hospital_id: hospitalId,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  helpline: null,
  helpline_verified_at: null,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  is_demo: true,
  is_active: false,
  revision: 0,
};

const mappedChange: StaffHospitalChange = {
  ...change,
  hospitalId,
  helpline: '16263',
  helplineVerified: true,
  mapLatitude: 24.900345,
  mapLongitude: 91.865234,
  mapTargetType: 'entrance',
  mapVerifiedAt: '2026-01-01T06:00:00.123456+06:00',
  expectedRevision: 4,
};

const mappedSaved: StaffHospitalRecord = {
  ...saved,
  helpline: '16263',
  helpline_verified_at: '2026-02-01T00:00:00Z',
  map_latitude: 24.900345,
  map_longitude: 91.865234,
  map_target_type: 'entrance',
  map_verified_at: '2026-01-01T00:00:00.123456Z',
  revision: 5,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffHospitalChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: saved }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('posts the complete validated change with session cookies and no caching', async () => {
    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'saved', data: saved });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.hospitalsPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(change),
      signal: expect.any(AbortSignal),
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected' } }],
    [403, { error: { code: 'MFA_REQUIRED' }, extra: true }],
    [503, {}],
    [201, { data: saved }],
    [413, { error: { code: 'REQUEST_BODY_TOO_LARGE' } }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each(['text/html', 'text/plain', 'application/problem+json'])(
    'rejects an unsupported response content type: %s',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: saved }), {
          headers: { 'Content-Type': contentType },
        }),
      );

      expect(await sendStaffHospitalChange(change)).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('rejects a missing response content type', async () => {
    const response = jsonResponse({ data: saved });
    response.headers.delete('Content-Type');
    fetchMock.mockResolvedValue(response);

    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: saved }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'saved', data: saved });
  });

  it('rejects malformed JSON and clears the timer', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts a timed-out request without retrying', async () => {
    let signal: AbortSignal | null | undefined;

    fetchMock.mockImplementation(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          signal = options?.signal;
          signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );

    const pending = sendStaffHospitalChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response arriving after the timeout', async () => {
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = sendStaffHospitalChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: saved }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body finishing after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: saved });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffHospitalChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: saved });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    null,
    {},
    { ...change, expectedRevision: 0 },
    { ...change, hospitalId, expectedRevision: null },
    { ...change, helplineVerified: true },
    { ...change, helpline: 'call us' },
    { ...change, role: 'super-admin' },
    { ...change, mapLatitude: 23 },
    { ...mappedChange, mapVerifiedAt: '2026-01-01T00:00:00.1234567Z' },
  ])('rejects invalid input before fetching or starting a timer', async (input) => {
    expect(await sendStaffHospitalChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('trims names and accepts map data with an equivalent timezone representation', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: mappedSaved }));

    expect(await sendStaffHospitalChange({ ...mappedChange, nameEn: '  Sylhet Osmani  ' })).toEqual(
      { status: 'saved', data: mappedSaved },
    );

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.hospitalsPath,
      expect.objectContaining({ body: JSON.stringify(mappedChange) }),
    );
  });

  it.each([
    [400, 'INVALID_HOSPITAL_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    [409, 'HOSPITAL_CHANGE_CONFLICT', 'conflict'],
    [409, 'HOSPITAL_SLUG_CONFLICT', 'slug-conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [422, 'HOSPITAL_REVISION_LIMIT', 'revision-limit'],
    [503, 'HOSPITAL_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'HOSPITAL_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'outcome-unknown'],
    [404, 'HOSPITAL_CHANGE_CONFLICT', 'outcome-unknown'],
    [409, 'HOSPITAL_NOT_FOUND', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s to %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffHospitalChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    { slug: 'other' },
    { is_demo: false },
    { revision: 1 },
    { map_latitude: 24.9 },
    { unexpected: true },
  ])('does not confirm a save that differs from the request: %j', async (patch) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...saved, ...patch } }));

    expect(await sendStaffHospitalChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects map data saved with a different microsecond', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: { ...mappedSaved, map_verified_at: '2026-01-01T00:00:00.123457Z' },
      }),
    );

    expect(await sendStaffHospitalChange(mappedChange)).toEqual({ status: 'outcome-unknown' });
  });

  it('keeps the largest valid request within the hospital body limit', async () => {
    const name = '𝕏'.repeat(200);
    const input = { ...mappedChange, nameBn: name, nameEn: name, helpline: '+' + '1'.repeat(15) };
    const data = { ...mappedSaved, name_bn: name, name_en: name, helpline: input.helpline };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(new TextEncoder().encode(JSON.stringify(input)).byteLength).toBeLessThanOrEqual(
      staffApiConfig.hospitalMutationMaxBodyBytes,
    );
    expect(await sendStaffHospitalChange(input)).toEqual({ status: 'saved', data });
  });
});
