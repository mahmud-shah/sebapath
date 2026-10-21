import type { z } from 'zod';

import { publicApiConfig } from '@/shared/config/public-api';

import { PublicApiError } from './public-api-error';

export async function fetchPublicJson<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const controller = new AbortController();
  let timedOut = false;

  const forwardAbort = () => {
    controller.abort();
  };

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, publicApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(path, {
      method: 'GET',
      headers: {
        Accept: publicApiConfig.jsonMediaType,
      },
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new PublicApiError('HTTP_ERROR', response.status);
    }

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== publicApiConfig.jsonMediaType) {
      throw new PublicApiError('INVALID_RESPONSE', response.status);
    }

    let body: unknown;

    try {
      body = await response.json();
    } catch {
      throw new PublicApiError('INVALID_RESPONSE', response.status);
    }

    if (controller.signal.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    const result = schema.safeParse(body);

    if (!result.success) {
      throw new PublicApiError('INVALID_RESPONSE', response.status);
    }

    return result.data;
  } catch (error: unknown) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    if (timedOut) {
      throw new PublicApiError('REQUEST_TIMEOUT');
    }

    if (error instanceof PublicApiError) {
      throw error;
    }

    throw new PublicApiError('NETWORK_ERROR');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
