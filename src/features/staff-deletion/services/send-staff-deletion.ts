'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffDeletionKind, StaffDeletionResult } from '../types/staff-deletion';
import {
  staffDeletionResponseSchema,
  staffDeletionTargetSchema,
} from '../utils/staff-deletion.schema';

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffDeletionResult['status'], 'deleted' | 'in-use'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_STAFF_DELETION', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [404, 'STAFF_RECORD_NOT_FOUND', 'not-found'],
  [409, 'STAFF_RECORD_CHANGED', 'conflict'],
  [503, 'STAFF_DELETION_UNAVAILABLE', 'unavailable'],
  [503, 'STAFF_DELETION_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffDeletion(
  kind: StaffDeletionKind,
  input: unknown,
): Promise<StaffDeletionResult> {
  const parsed = staffDeletionTargetSchema.safeParse(input);

  if (!parsed.success || (kind === 'hospital' && parsed.data.recordId !== parsed.data.hospitalId)) {
    return { status: 'invalid' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.deletionPaths[kind], {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(parsed.data),
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== 'application/json') {
      return { status: 'outcome-unknown' };
    }

    const body: unknown = await response.json();

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    if (response.status === 200) {
      const outcome = staffDeletionResponseSchema.safeParse(body);

      return outcome.success ? outcome.data.data : { status: 'outcome-unknown' };
    }

    const error = errorSchema.safeParse(body);

    if (!error.success) {
      return { status: 'outcome-unknown' };
    }

    const mapping = errorMappings.find(
      ([status, code]) => status === response.status && code === error.data.error.code,
    );

    return { status: mapping?.[2] ?? 'outcome-unknown' };
  } catch {
    return { status: 'outcome-unknown' };
  } finally {
    clearTimeout(timeout);
  }
}
