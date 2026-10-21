import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { publicApiConfig } from '@/shared/config/public-api';

import { fetchPublicJson } from './fetch-public-json';

const responseSchema = z.object({
  value: z.string(),
});

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('fetchPublicJson', () => {
  it('returns validated JSON', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ value: 'বাংলা' }));

    await expect(fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema)).resolves.toEqual({
      value: 'বাংলা',
    });
  });

  it('preserves an unsuccessful HTTP status without exposing its body', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { code: 'INTERNAL_DATABASE_DETAIL' } }, { status: 404 }),
    );

    await expect(
      fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema),
    ).rejects.toMatchObject({
      name: 'PublicApiError',
      code: 'HTTP_ERROR',
      status: 404,
      message: 'HTTP_ERROR',
    });
  });

  it('rejects an HTML response even when its HTTP status is successful', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('<html>Unavailable</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(
      fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
      status: 200,
    });
  });

  it('rejects malformed JSON', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('{"value":', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects JSON that does not match the expected contract', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ value: 123 }));

    await expect(
      fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('converts a connection failure into a network error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(
      fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: null,
    });
  });

  it('does not start a request when its caller has already cancelled it', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema, controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cancels an in-flight request when its caller aborts', async () => {
    fetchMock.mockImplementationOnce(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              reject(new DOMException('Cancelled', 'AbortError'));
            },
            { once: true },
          );
        }),
    );

    const controller = new AbortController();

    const pending = fetchPublicJson(
      publicApiConfig.hospitalsPath,
      responseSchema,
      controller.signal,
    );

    const assertion = expect(pending).rejects.toMatchObject({
      name: 'AbortError',
    });

    controller.abort();

    await assertion;
  });

  it('stops a stalled request at the configured timeout', async () => {
    vi.useFakeTimers();

    fetchMock.mockImplementationOnce(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              reject(new DOMException('Cancelled', 'AbortError'));
            },
            { once: true },
          );
        }),
    );

    const pending = fetchPublicJson(publicApiConfig.hospitalsPath, responseSchema);

    const assertion = expect(pending).rejects.toMatchObject({
      code: 'REQUEST_TIMEOUT',
      status: null,
    });

    await vi.advanceTimersByTimeAsync(publicApiConfig.requestTimeoutMs);

    await assertion;
  });
});
