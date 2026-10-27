'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffAccessResult } from '../types/staff-access-result';
import { staffAccessSchema } from '../utils/staff-access.schema';

const responseSchema = z.strictObject({
  data: staffAccessSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

export async function fetchStaffAccess(
  expectedUserId: string,
  signal?: AbortSignal,
): Promise<StaffAccessResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  if (!z.uuid().safeParse(expectedUserId).success) {
    return { status: 'unavailable' };
  }

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.accessPath, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    });

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== 'application/json') {
      return { status: 'unavailable' };
    }

    const body: unknown = await response.json();

    if (controller.signal.aborted) {
      return { status: 'unavailable' };
    }

    if (response.status === 200) {
      const parsed = responseSchema.safeParse(body);

      if (!parsed.success || parsed.data.data.user_id !== expectedUserId) {
        return { status: 'unavailable' };
      }

      return {
        status: 'resolved',
        access: parsed.data.data,
      };
    }

    const parsedError = errorSchema.safeParse(body);

    if (!parsedError.success) {
      return { status: 'unavailable' };
    }

    const code = parsedError.data.error.code;

    if (response.status === 401 && code === 'AUTHENTICATION_REQUIRED') {
      return { status: 'signed-out' };
    }

    if (response.status === 403 && code === 'MFA_REQUIRED') {
      return { status: 'mfa-required' };
    }

    if (response.status === 403 && code === 'STAFF_ACCOUNT_UNAVAILABLE') {
      return { status: 'account-unavailable' };
    }

    return { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', forwardAbort);

    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }
  }
}
