'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { HospitalAdminChangeResult } from '../types/hospital-admin-change-result';
import { hospitalAdminChangeSchema } from '../utils/hospital-admin-change.schema';

const responseSchema = z.strictObject({
  data: z.strictObject({
    revision: z.int().min(0),
  }),
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

function mapError(status: number, code: string): HospitalAdminChangeResult {
  switch (`${status}:${code}`) {
    case '400:INVALID_ROLE_CHANGE':
    case '400:INVALID_JSON':
    case '413:BODY_TOO_LARGE':
    case '415:UNSUPPORTED_MEDIA_TYPE':
      return { status: 'invalid' };

    case '401:AUTHENTICATION_REQUIRED':
      return { status: 'signed-out' };

    case '403:MFA_REQUIRED':
      return { status: 'mfa-required' };

    case '403:STAFF_ACCOUNT_UNAVAILABLE':
      return { status: 'account-unavailable' };

    case '403:SUPER_ADMIN_REQUIRED':
    case '403:INVALID_REQUEST_ORIGIN':
      return { status: 'forbidden' };

    case '409:ROLE_CHANGE_CONFLICT':
      return { status: 'conflict' };

    case '404:HOSPITAL_NOT_FOUND':
      return { status: 'hospital-not-found' };

    case '404:HOSPITAL_ADMIN_NOT_FOUND':
      return { status: 'membership-not-found' };

    case '422:ADMIN_USER_NOT_ELIGIBLE':
      return { status: 'user-not-eligible' };

    case '503:ROLE_CHANGE_UNAVAILABLE':
      return { status: 'unavailable' };

    default:
      return { status: 'outcome-unknown' };
  }
}

export async function sendHospitalAdminChange(
  input: unknown,
  signal?: AbortSignal,
): Promise<HospitalAdminChangeResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const parsed = hospitalAdminChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const body = JSON.stringify(parsed.data);
  const controller = new AbortController();
  const forwardAbort = () => controller.abort();

  signal?.addEventListener('abort', forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.hospitalAdminPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body,
      signal: controller.signal,
    });

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== 'application/json') {
      return { status: 'outcome-unknown' };
    }

    const responseBody: unknown = await response.json();

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    if (response.status === 200) {
      const result = responseSchema.safeParse(responseBody);

      if (!result.success) {
        return { status: 'outcome-unknown' };
      }

      const revision = result.data.data.revision;
      const previousRevision = parsed.data.expectedRevision;
      const validRevision =
        previousRevision === null
          ? revision === 0
          : revision === previousRevision ||
            (previousRevision < Number.MAX_SAFE_INTEGER && revision === previousRevision + 1);

      if (!validRevision) {
        return { status: 'outcome-unknown' };
      }

      return { status: 'saved', revision };
    }

    const error = errorSchema.safeParse(responseBody);

    if (!error.success) {
      return { status: 'outcome-unknown' };
    }

    return mapError(response.status, error.data.error.code);
  } catch {
    return { status: 'outcome-unknown' };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
