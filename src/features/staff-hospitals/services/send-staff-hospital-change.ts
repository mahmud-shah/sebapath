'use client';

import { z } from 'zod';

import { timestampMicroseconds } from '@/features/staff-notices/utils/notice-time';
import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffHospitalSaveResult } from '../types/staff-hospital-record';
import { savedHospitalMatchesChange } from '../utils/saved-hospital-matches-change';
import {
  staffHospitalChangeSchema,
  staffHospitalRecordSchema,
} from '../utils/staff-hospital-record.schema';

const responseSchema = z.strictObject({
  data: staffHospitalRecordSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffHospitalSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_HOSPITAL_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [409, 'HOSPITAL_CHANGE_CONFLICT', 'conflict'],
  [409, 'HOSPITAL_SLUG_CONFLICT', 'slug-conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [422, 'HOSPITAL_REVISION_LIMIT', 'revision-limit'],
  [503, 'HOSPITAL_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'HOSPITAL_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffHospitalChange(input: unknown): Promise<StaffHospitalSaveResult> {
  const parsed = staffHospitalChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;

  if (change.mapVerifiedAt !== null && timestampMicroseconds(change.mapVerifiedAt) === null) {
    return { status: 'invalid' };
  }

  const body = JSON.stringify(change);

  if (new TextEncoder().encode(body).byteLength > staffApiConfig.hospitalMutationMaxBodyBytes) {
    return { status: 'invalid' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.hospitalsPath, {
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

      if (!saved.success || !savedHospitalMatchesChange(saved.data.data, change)) {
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
