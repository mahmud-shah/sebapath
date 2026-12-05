import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

export type ErrorMappings<S extends string> = ReadonlyArray<readonly [number, string, S]>;

type Request = Readonly<{ method: 'GET' }> | Readonly<{ method: 'POST'; body: unknown }>;

export type StaffInviteApiResult<T, S extends string> =
  Readonly<{ status: 'ok'; data: T }> | Readonly<{ status: S | 'failed' }>;

export async function requestStaffInviteApi<T, S extends string>(
  path: string,
  request: Request,
  dataSchema: z.ZodType<T>,
  errorMappings: ErrorMappings<S>,
  signal?: AbortSignal,
): Promise<StaffInviteApiResult<T, S>> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(path, {
      method: request.method,
      headers:
        request.method === 'POST'
          ? { Accept: 'application/json', 'Content-Type': 'application/json' }
          : { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      ...(request.method === 'POST' ? { body: JSON.stringify(request.body) } : {}),
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      return { status: 'failed' };
    }

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== 'application/json') {
      return { status: 'failed' };
    }

    const body: unknown = await response.json();

    if (controller.signal.aborted) {
      return { status: 'failed' };
    }

    if (response.status === 200) {
      const parsed = z.strictObject({ data: dataSchema }).safeParse(body);

      return parsed.success ? { status: 'ok', data: parsed.data.data } : { status: 'failed' };
    }

    const error = errorSchema.safeParse(body);

    if (!error.success) {
      return { status: 'failed' };
    }

    const mapping = errorMappings.find(
      ([status, code]) => status === response.status && code === error.data.error.code,
    );

    return { status: mapping?.[2] ?? 'failed' };
  } catch {
    return { status: 'failed' };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', forwardAbort);

    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }
  }
}
