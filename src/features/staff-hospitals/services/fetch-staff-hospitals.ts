'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffHospitalsResult } from '../types/staff-hospitals-result';
import { staffHospitalsResponseSchema } from '../utils/staff-hospitals-response.schema';

const responseSchema = z.strictObject({
  data: staffHospitalsResponseSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

export async function fetchStaffHospitals(
  expectedUserId: string,
  signal?: AbortSignal,
): Promise<StaffHospitalsResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const parsedUserId = z.uuid().safeParse(expectedUserId);

  if (!parsedUserId.success) {
    return { status: 'unavailable' };
  }

  const normalizedUserId = parsedUserId.data.toLowerCase();
  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.hospitalsPath, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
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

      if (!parsed.success || parsed.data.data.user_id !== normalizedUserId) {
        return { status: 'unavailable' };
      }

      return {
        status: 'resolved',
        data: parsed.data.data,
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

    if (response.status === 403) {
      switch (code) {
        case 'MFA_REQUIRED':
          return { status: 'mfa-required' };

        case 'STAFF_ACCOUNT_UNAVAILABLE':
          return { status: 'account-unavailable' };

        case 'STAFF_ACCESS_REQUIRED':
          return { status: 'forbidden' };
      }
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
