'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { HospitalAdminMembershipResult } from '../types/hospital-admin-membership-result';
import {
  hospitalAdminMembershipQuerySchema,
  hospitalAdminMembershipSchema,
} from '../utils/hospital-admin-membership.schema';

const responseSchema = z.strictObject({
  data: hospitalAdminMembershipSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

function mapError(status: number, code: string): HospitalAdminMembershipResult {
  if (status === 400 && code === 'INVALID_MEMBERSHIP_QUERY') {
    return { status: 'invalid' };
  }

  if (status === 401 && code === 'AUTHENTICATION_REQUIRED') {
    return { status: 'signed-out' };
  }

  if (status === 403) {
    switch (code) {
      case 'MFA_REQUIRED':
        return { status: 'mfa-required' };

      case 'STAFF_ACCOUNT_UNAVAILABLE':
        return { status: 'account-unavailable' };

      case 'SUPER_ADMIN_REQUIRED':
        return { status: 'forbidden' };
    }
  }

  if (status === 404 && code === 'HOSPITAL_NOT_FOUND') {
    return { status: 'hospital-not-found' };
  }

  return { status: 'unavailable' };
}

export async function fetchHospitalAdminMembership(
  input: unknown,
  signal?: AbortSignal,
): Promise<HospitalAdminMembershipResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const query = hospitalAdminMembershipQuerySchema.safeParse(input);

  if (!query.success) {
    return { status: 'invalid' };
  }

  const searchParams = new URLSearchParams(query.data);
  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(`${staffApiConfig.hospitalAdminPath}?${searchParams}`, {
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

      if (
        !parsed.success ||
        parsed.data.data.hospital_id !== query.data.hospitalId ||
        parsed.data.data.user_id !== query.data.userId
      ) {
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

    return mapError(response.status, parsedError.data.error.code);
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
