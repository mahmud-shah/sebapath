'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffReportChangeResult } from '../types/staff-reports';
import { savedReportMatchesChange } from '../utils/saved-report-matches-change';
import { savedStaffReportSchema, staffReportChangeSchema } from '../utils/staff-report.schema';

const responseSchema = z.strictObject({
  data: savedStaffReportSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffReportChangeResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_REPORT_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'REPORT_CHANGE_CONFLICT', 'conflict'],
  [404, 'REPORT_NOT_FOUND', 'report-not-found'],
  [422, 'REPORT_REVISION_LIMIT', 'revision-limit'],
  [503, 'REPORT_CHANGE_UNAVAILABLE', 'unavailable'],
  [503, 'REPORT_CHANGE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffReportStatus(input: unknown): Promise<StaffReportChangeResult> {
  const parsed = staffReportChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.brokerReportsPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(change),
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
      const saved = responseSchema.safeParse(body);

      if (!saved.success || !savedReportMatchesChange(saved.data.data, change)) {
        return { status: 'outcome-unknown' };
      }

      return { status: 'saved', data: saved.data.data };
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
    // A lost response does not establish whether the database committed.
    return { status: 'outcome-unknown' };
  } finally {
    clearTimeout(timeout);
  }
}
