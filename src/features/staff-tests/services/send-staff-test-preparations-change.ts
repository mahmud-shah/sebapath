'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffTestPreparationsSaveResult } from '../types/staff-test-preparations';
import { savedPreparationsMatchChange } from '../utils/saved-preparations-match-change';
import {
  savedTestPreparationsSchema,
  staffTestPreparationsChangeSchema,
} from '../utils/staff-test-preparations.schema';

const responseSchema = z.strictObject({
  data: savedTestPreparationsSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffTestPreparationsSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_TEST_PREPARATIONS_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'TEST_PREPARATIONS_CHANGE_CONFLICT', 'conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [404, 'TEST_NOT_FOUND', 'test-not-found'],
  [503, 'TEST_PREPARATIONS_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'TEST_PREPARATIONS_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffTestPreparationsChange(
  input: unknown,
): Promise<StaffTestPreparationsSaveResult> {
  const parsed = staffTestPreparationsChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  const body = JSON.stringify(change);

  if (
    new TextEncoder().encode(body).byteLength > staffApiConfig.testPreparationMutationMaxBodyBytes
  ) {
    return { status: 'invalid' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.testPreparationsPath, {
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

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== 'application/json') {
      return { status: 'outcome-unknown' };
    }

    const responseBody: unknown = await response.json();

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    if (response.status === 200) {
      const saved = responseSchema.safeParse(responseBody);

      if (!saved.success || !savedPreparationsMatchChange(saved.data.data, change)) {
        return { status: 'outcome-unknown' };
      }

      return { status: 'saved', data: saved.data.data };
    }

    const error = errorSchema.safeParse(responseBody);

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
