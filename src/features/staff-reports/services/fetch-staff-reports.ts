'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffReportsResult } from '../types/staff-reports';
import { reportPageMatchesQuery } from '../utils/report-page-matches-query';
import { staffReportsQuerySchema, staffReportsResponseSchema } from '../utils/staff-report.schema';

const responseSchema = z.strictObject({
  data: staffReportsResponseSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

const userIdSchema = z.uuid().transform((value) => value.toLowerCase());

type FailureStatus = Exclude<StaffReportsResult['status'], 'resolved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_REPORT_QUERY', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [503, 'STAFF_REPORTS_UNAVAILABLE', 'unavailable'],
];

export async function fetchStaffReports(
  expectedUserId: string,
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffReportsResult> {
  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const query = staffReportsQuerySchema.safeParse(input);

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
      status: query.data.status,
    });

    if (query.data.before !== null) {
      search.set('beforeCreatedAt', query.data.before.createdAt);
      search.set('beforeReportId', query.data.before.reportId);
    }

    const response = await fetch(`${staffApiConfig.brokerReportsPath}?${search.toString()}`, {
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
        parsed.data.data.hospital_id !== query.data.hospitalId ||
        !reportPageMatchesQuery(parsed.data.data, query.data, staffApiConfig.brokerReportPageSize)
      ) {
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
