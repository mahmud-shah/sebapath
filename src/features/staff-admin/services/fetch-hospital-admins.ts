'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { HospitalAdminsResult } from '../types/hospital-admin-directory';
import {
  hospitalAdminsQuerySchema,
  hospitalAdminsResponseSchema,
} from '../utils/hospital-admin-directory.schema';

const responseSchema = z.strictObject({
  data: hospitalAdminsResponseSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

const userIdSchema = z.uuid().transform((value) => value.toLowerCase());

type FailureStatus = Exclude<HospitalAdminsResult['status'], 'resolved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_HOSPITAL_ID', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [503, 'HOSPITAL_ADMINS_UNAVAILABLE', 'unavailable'],
];

export async function fetchHospitalAdmins(
  expectedUserId: string,
  input: unknown,
  signal?: AbortSignal,
): Promise<HospitalAdminsResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const query = hospitalAdminsQuerySchema.safeParse(input);

  if (!query.success) {
    return { status: 'invalid' };
  }

  const userId = userIdSchema.safeParse(expectedUserId);

  if (!userId.success) {
    return { status: 'unavailable' };
  }

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const search = new URLSearchParams({
      hospitalId: query.data.hospitalId,
    });

    const response = await fetch(`${staffApiConfig.hospitalAdminsPath}?${search.toString()}`, {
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

      if (
        !parsed.success ||
        parsed.data.data.user_id !== userId.data ||
        parsed.data.data.hospital_id !== query.data.hospitalId
      ) {
        return { status: 'unavailable' };
      }

      return {
        status: 'resolved',
        data: parsed.data.data,
      };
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
