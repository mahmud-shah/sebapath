import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import { requestStaffInviteApi } from './request-staff-invite-api';

const fetchMock = vi.fn<typeof fetch>();
const dataSchema = z.strictObject({ value: z.number() });
const mappings = [
  [409, 'CONFLICT_CODE', 'conflict'],
  [503, 'UNAVAILABLE_CODE', 'unavailable'],
] as const;

function jsonResponse(body: unknown, status = 200, type = 'application/json') {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } });
}

describe('requestStaffInviteApi', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: { value: 1 } }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('posts JSON same-origin without caching or redirects', async () => {
    await expect(
      requestStaffInviteApi('/api/x', { method: 'POST', body: { a: 1 } }, dataSchema, mappings),
    ).resolves.toEqual({ status: 'ok', data: { value: 1 } });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/x', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify({ a: 1 }),
      signal: expect.any(AbortSignal),
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gets without a body', async () => {
    await requestStaffInviteApi('/api/x?y=1', { method: 'GET' }, dataSchema, mappings);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/x?y=1', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    {
      name: 'a mapped error',
      response: () => jsonResponse({ error: { code: 'CONFLICT_CODE' } }, 409),
      status: 'conflict',
    },
    {
      name: 'another mapped error',
      response: () => jsonResponse({ error: { code: 'UNAVAILABLE_CODE' } }, 503),
      status: 'unavailable',
    },
    {
      name: 'a code with the wrong status',
      response: () => jsonResponse({ error: { code: 'CONFLICT_CODE' } }, 400),
      status: 'failed',
    },
    {
      name: 'an unknown code',
      response: () => jsonResponse({ error: { code: 'OTHER' } }, 409),
      status: 'failed',
    },
    {
      name: 'a malformed error',
      response: () => jsonResponse({ error: 'CONFLICT_CODE' }, 409),
      status: 'failed',
    },
    {
      name: 'malformed data',
      response: () => jsonResponse({ data: { value: 'one' } }),
      status: 'failed',
    },
    {
      name: 'extra fields',
      response: () => jsonResponse({ data: { value: 1 }, debug: true }),
      status: 'failed',
    },
    {
      name: 'an HTML page',
      response: () => jsonResponse({ data: { value: 1 } }, 200, 'text/html'),
      status: 'failed',
    },
  ])('returns $status for $name', async ({ response, status }) => {
    fetchMock.mockResolvedValue(response());

    await expect(
      requestStaffInviteApi('/api/x', { method: 'GET' }, dataSchema, mappings),
    ).resolves.toEqual({ status });
  });

  it('returns failed when the network fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      requestStaffInviteApi('/api/x', { method: 'GET' }, dataSchema, mappings),
    ).resolves.toEqual({ status: 'failed' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up after the request timeout', async () => {
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
        }),
    );

    const result = requestStaffInviteApi('/api/x', { method: 'GET' }, dataSchema, mappings);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    await expect(result).resolves.toEqual({ status: 'failed' });
  });

  it('throws AbortError when the caller aborts', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
        }),
    );

    const result = requestStaffInviteApi(
      '/api/x',
      { method: 'GET' },
      dataSchema,
      mappings,
      controller.signal,
    );
    controller.abort();

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('throws AbortError without fetching when already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      requestStaffInviteApi('/api/x', { method: 'GET' }, dataSchema, mappings, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
