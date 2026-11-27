'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffUserLookupResult } from '../types/hospital-admin-directory';
import {
  staffUserLookupResponseSchema,
  staffUserLookupSchema,
} from '../utils/hospital-admin-directory.schema';

const responseSchema = z.strictObject({
  data: staffUserLookupResponseSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffUserLookupResult['status'], 'resolved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_EMAIL', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [409, 'STAFF_EMAIL_AMBIGUOUS', 'ambiguous'],
  [503, 'STAFF_USER_LOOKUP_UNAVAILABLE', 'unavailable'],
];

export async function sendStaffUserLookup(
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffUserLookupResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const query = staffUserLookupSchema.safeParse(input);

  if (!query.success) {
    return { status: 'invalid' };
  }

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.staffUserLookupPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(query.data),
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      return { status: 'unavailable' };
    }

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

      if (!parsed.success || parsed.data.data.email !== query.data.email) {
        return { status: 'unavailable' };
      }

      return { status: 'resolved', data: parsed.data.data };
    }

    const error = errorSchema.safeParse(body);

    if (!error.success) {
      return { status: 'unavailable' };
    }

    const mapping = errorMappings.find(
      ([status, code]) => status === response.status && code === error.data.error.code,
    );

    return { status: mapping?.[2] ?? 'unavailable' };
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
