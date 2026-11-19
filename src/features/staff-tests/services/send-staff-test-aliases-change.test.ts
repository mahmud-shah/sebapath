import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { SavedTestAliases, StaffTestAliasesChange } from '../types/staff-test-aliases';
import { sendStaffTestAliasesChange } from './send-staff-test-aliases-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = 'a4000000-0000-4000-8000-000000000001';
const aliasId = 'a5000000-0000-4000-8000-000000000001';
const newAliasId = 'a5000000-0000-4000-8000-000000000002';

const change: StaffTestAliasesChange = {
  hospitalId,
  testId,
  expectedAliases: [{ aliasId, alias: 'cbc', language: 'en' }],
  aliases: [
    { alias: 'CBC', language: 'en' },
    { alias: 'সিবিসি', language: 'bn' },
  ],
};

const test: SavedTestAliases = {
  hospital_id: hospitalId,
  test_id: testId,
  aliases: [
    { alias_id: newAliasId, alias: 'সিবিসি', language: 'bn' },
    { alias_id: aliasId, alias: 'CBC', language: 'en' },
  ],
};

function maximumChange(): StaffTestAliasesChange {
  const names = Array.from(
    { length: 20 },
    (_, index) => `${String.fromCharCode(65 + index)}${'ক'.repeat(239)}`,
  );

  return {
    ...change,
    expectedAliases: names.map((alias, index) => ({
      aliasId: `a5000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      alias,
      language: 'bn',
    })),
    aliases: names.map((alias) => ({ alias, language: 'bn' })),
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffTestAliasesChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: test }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    null,
    {},
    { ...change, testId: 'invalid' },
    { ...change, expectedAliases: undefined },
    { ...change, role: 'super-admin' },
    {
      ...change,
      aliases: [
        { alias: 'cbc', language: 'en' },
        { alias: ' CBC ', language: 'bn' },
      ],
    },
    { ...change, aliases: [{ alias: ' ', language: 'en' }] },
    { ...change, aliases: [{ alias: 'cbc', language: 'hindi' }] },
  ])('rejects invalid input before fetching or starting a timer', async (input) => {
    expect(await sendStaffTestAliasesChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'saved', data: test });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.testAliasesPath, {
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

  it('trims new names and normalizes IDs before sending', async () => {
    await sendStaffTestAliasesChange({
      ...change,
      testId: testId.toUpperCase(),
      expectedAliases: [{ aliasId: aliasId.toUpperCase(), alias: 'cbc', language: 'en' }],
      aliases: [
        { alias: '  CBC  ', language: 'en' },
        { alias: 'সিবিসি', language: 'bn' },
      ],
    });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.testAliasesPath,
      expect.objectContaining({ body: JSON.stringify(change) }),
    );
  });

  it('accepts the saved aliases in any order', async () => {
    const data = { ...test, aliases: [...test.aliases].reverse() };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'saved', data });
  });

  it.each<{ name: string; data: unknown }>([
    {
      name: 'another hospital',
      data: { ...test, hospital_id: '10000000-0000-4000-8000-000000000002' },
    },
    { name: 'another test', data: { ...test, test_id: 'a4000000-0000-4000-8000-000000000002' } },
    { name: 'a missing alias', data: { ...test, aliases: test.aliases.slice(0, 1) } },
    {
      name: 'a changed name',
      data: { ...test, aliases: [test.aliases[0], { ...test.aliases[1], alias: 'cbc' }] },
    },
    {
      name: 'a changed language',
      data: { ...test, aliases: [test.aliases[0], { ...test.aliases[1], language: 'banglish' }] },
    },
  ])('rejects a saved response with $name', async ({ data }) => {
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: test, extra: true },
    { data: { ...test, user_id: 'a8000000-0000-4000-8000-000000000001' } },
    { data: { ...test, aliases: [{ ...test.aliases[0], alias_id: 'invalid' }] } },
  ])('rejects malformed success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    [400, 'INVALID_TEST_ALIASES_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'TEST_ALIASES_CHANGE_CONFLICT', 'conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'TEST_NOT_FOUND', 'test-not-found'],
    [503, 'TEST_ALIASES_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'TEST_ALIASES_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected' } }],
    [403, { error: { code: 'MFA_REQUIRED' }, extra: true }],
    [503, {}],
    [201, { data: test }],
    [413, { error: { code: 'REQUEST_BODY_TOO_LARGE' } }],
    [404, { error: { code: 'ROOM_NOT_FOUND' } }],
    [422, { error: { code: 'TEST_REVISION_LIMIT' } }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each(['text/html', 'text/plain', 'application/problem+json'])(
    'rejects an unsupported response content type: %s',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: test }), {
          headers: { 'Content-Type': contentType },
        }),
      );

      expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('rejects a missing response content type', async () => {
    const response = jsonResponse({ data: test });
    response.headers.delete('Content-Type');
    fetchMock.mockResolvedValue(response);

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: test }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'saved', data: test });
  });

  it('rejects malformed JSON and clears the timer', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts the largest valid change within the alias request limit', async () => {
    const input = maximumChange();
    const data: SavedTestAliases = {
      ...test,
      aliases: input.aliases.map((item, index) => ({
        alias_id: `a5000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        ...item,
      })),
    };
    const bytes = new TextEncoder().encode(JSON.stringify(input)).byteLength;
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(bytes).toBeGreaterThan(staffApiConfig.mutationMaxBodyBytes);
    expect(bytes).toBeLessThanOrEqual(staffApiConfig.testAliasMutationMaxBodyBytes);
    expect(await sendStaffTestAliasesChange(input)).toEqual({ status: 'saved', data });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffTestAliasesChange(change)).toEqual({ status: 'outcome-unknown' });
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

    const pending = sendStaffTestAliasesChange(change);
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

    const pending = sendStaffTestAliasesChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: test }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body finishing after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: test });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffTestAliasesChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: test });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
