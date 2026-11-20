'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffNoticeSaveResult } from '../types/staff-notice-save-result';
import { savedNoticeMatchesChange } from '../utils/saved-notice-matches-change';
import { staffNoticeChangeSchema, staffNoticeSchema } from '../utils/staff-notice.schema';

const responseSchema = z.strictObject({
  data: staffNoticeSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffNoticeSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_NOTICE_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'NOTICE_CHANGE_CONFLICT', 'conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [404, 'NOTICE_NOT_FOUND', 'notice-not-found'],
  [404, 'TEST_NOT_FOUND', 'test-not-found'],
  [404, 'ROOM_NOT_FOUND', 'room-not-found'],
  [422, 'NOTICE_REVISION_LIMIT', 'revision-limit'],
  [503, 'NOTICE_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'NOTICE_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffNoticeChange(input: unknown): Promise<StaffNoticeSaveResult> {
  const parsed = staffNoticeChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.noticesPath, {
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

      if (!saved.success) {
        return { status: 'outcome-unknown' };
      }

      const notice = saved.data.data;
      const previousRevision = change.expectedRevision;
      const validRevision =
        previousRevision === null
          ? notice.revision === 0
          : notice.revision === previousRevision ||
            (previousRevision < Number.MAX_SAFE_INTEGER &&
              notice.revision === previousRevision + 1);

      if (!validRevision || !savedNoticeMatchesChange(notice, change)) {
        return { status: 'outcome-unknown' };
      }

      return {
        status: 'saved',
        data: notice,
      };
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
