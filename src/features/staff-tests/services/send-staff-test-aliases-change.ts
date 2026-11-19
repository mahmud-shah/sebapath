'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffTestAliasesSaveResult } from '../types/staff-test-aliases';
import { savedAliasesMatchChange } from '../utils/saved-aliases-match-change';
import {
  savedTestAliasesSchema,
  staffTestAliasesChangeSchema,
} from '../utils/staff-test-aliases.schema';

const responseSchema = z.strictObject({
  data: savedTestAliasesSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffTestAliasesSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_TEST_ALIASES_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'TEST_ALIASES_CHANGE_CONFLICT', 'conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [404, 'TEST_NOT_FOUND', 'test-not-found'],
  [503, 'TEST_ALIASES_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'TEST_ALIASES_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffTestAliasesChange(
  input: unknown,
): Promise<StaffTestAliasesSaveResult> {
  const parsed = staffTestAliasesChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  const body = JSON.stringify(change);

  if (new TextEncoder().encode(body).byteLength > staffApiConfig.testAliasMutationMaxBodyBytes) {
    return { status: 'invalid' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.testAliasesPath, {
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

      if (!saved.success || !savedAliasesMatchChange(saved.data.data, change)) {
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
