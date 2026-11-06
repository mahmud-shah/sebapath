'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffDepartmentSaveResult } from '../types/staff-department-save-result';
import {
  staffDepartmentChangeSchema,
  staffDepartmentSchema,
} from '../utils/staff-department.schema';

const responseSchema = z.strictObject({
  data: staffDepartmentSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffDepartmentSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_DEPARTMENT_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'DEPARTMENT_CHANGE_CONFLICT', 'conflict'],
  [409, 'DEPARTMENT_SLUG_CONFLICT', 'slug-conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [404, 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
  [422, 'DEPARTMENT_REVISION_LIMIT', 'revision-limit'],
  [503, 'DEPARTMENT_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'DEPARTMENT_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffDepartmentChange(
  input: unknown,
): Promise<StaffDepartmentSaveResult> {
  const parsed = staffDepartmentChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.departmentsPath, {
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

      const department = saved.data.data;
      const previousRevision = change.expectedRevision;
      const validRevision =
        previousRevision === null
          ? department.revision === 0
          : department.revision === previousRevision ||
            (previousRevision < Number.MAX_SAFE_INTEGER &&
              department.revision === previousRevision + 1);

      if (
        department.hospital_id !== change.hospitalId ||
        (change.departmentId !== null && department.department_id !== change.departmentId) ||
        department.slug !== change.slug ||
        department.name_bn !== change.nameBn ||
        department.name_en !== change.nameEn ||
        department.is_active !== change.isActive ||
        !validRevision
      ) {
        return { status: 'outcome-unknown' };
      }

      return {
        status: 'saved',
        data: department,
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
