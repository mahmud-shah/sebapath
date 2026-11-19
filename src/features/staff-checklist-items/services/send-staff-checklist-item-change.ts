'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffChecklistItemSaveResult } from '../types/staff-checklist-item-save-result';
import {
  staffChecklistItemChangeSchema,
  staffChecklistItemSchema,
} from '../utils/staff-checklist-item.schema';

const responseSchema = z.strictObject({
  data: staffChecklistItemSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffChecklistItemSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_CHECKLIST_ITEM_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'CHECKLIST_ITEM_CHANGE_CONFLICT', 'conflict'],
  [409, 'CHECKLIST_ITEM_SLUG_CONFLICT', 'slug-conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [404, 'CHECKLIST_ITEM_NOT_FOUND', 'checklist-item-not-found'],
  [422, 'CHECKLIST_ITEM_REVISION_LIMIT', 'revision-limit'],
  [503, 'CHECKLIST_ITEM_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'CHECKLIST_ITEM_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffChecklistItemChange(
  input: unknown,
): Promise<StaffChecklistItemSaveResult> {
  const parsed = staffChecklistItemChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.checklistItemsPath, {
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

      const item = saved.data.data;
      const previousRevision = change.expectedRevision;
      const validRevision =
        previousRevision === null
          ? item.revision === 0
          : item.revision === previousRevision ||
            (previousRevision < Number.MAX_SAFE_INTEGER && item.revision === previousRevision + 1);

      if (
        item.hospital_id !== change.hospitalId ||
        (change.itemId !== null && item.item_id !== change.itemId) ||
        item.slug !== change.slug ||
        item.name_bn !== change.nameBn ||
        item.name_en !== change.nameEn ||
        item.description_bn !== change.descriptionBn ||
        item.description_en !== change.descriptionEn ||
        item.is_active !== change.isActive ||
        !validRevision
      ) {
        return { status: 'outcome-unknown' };
      }

      return {
        status: 'saved',
        data: item,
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
