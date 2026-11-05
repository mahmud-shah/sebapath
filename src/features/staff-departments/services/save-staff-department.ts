import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffDepartmentSaveResult } from '../types/staff-department-save-result';
import {
  staffDepartmentChangeSchema,
  staffDepartmentSchema,
} from '../utils/staff-department.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function accessFailure(code: string, message: string): StaffDepartmentSaveResult | null {
  if (code !== '42501') {
    return null;
  }

  switch (message) {
    case 'AUTHENTICATION_REQUIRED':
      return { status: 'signed-out' };
    case 'MFA_REQUIRED':
      return { status: 'mfa-required' };
    case 'STAFF_ACCOUNT_UNAVAILABLE':
      return { status: 'account-unavailable' };
    case 'HOSPITAL_ACCESS_REQUIRED':
      return { status: 'forbidden' };
    default:
      return null;
  }
}

export async function saveStaffDepartment(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffDepartmentSaveResult> {
  const parsed = staffDepartmentChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  let writeAttempted = false;

  try {
    const client = createStaffServerClient(cookies);
    const userResult = await client.auth.getUser();

    if (userResult.error) {
      return {
        status: userResult.error.name === 'AuthSessionMissingError' ? 'signed-out' : 'unavailable',
      };
    }

    const user = userResult.data.user;

    if (!user || user.is_anonymous) {
      return { status: 'signed-out' };
    }

    const accessResult = await client
      .rpc('get_staff_access')
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (accessResult.error) {
      return (
        accessFailure(accessResult.error.code, accessResult.error.message) ?? {
          status: 'unavailable',
        }
      );
    }

    const access = staffAccessSchema.safeParse(accessResult.data);

    if (!access.success || access.data.user_id.toLowerCase() !== user.id.toLowerCase()) {
      return { status: 'unavailable' };
    }

    const change = parsed.data;
    const authorized =
      access.data.role === 'super-admin' ||
      (access.data.role === 'hospital-admin' &&
        access.data.hospital_ids.some((id) => id.toLowerCase() === change.hospitalId));

    if (!authorized) {
      return { status: 'forbidden' };
    }

    const signal = AbortSignal.timeout(apiConfig.databaseTimeoutMs);
    writeAttempted = true;

    const result = await client
      .rpc('save_staff_department', {
        p_hospital_id: change.hospitalId,
        p_department_id: change.departmentId,
        p_slug: change.slug,
        p_name_bn: change.nameBn,
        p_name_en: change.nameEn,
        p_is_active: change.isActive,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      const { code, message } = result.error;
      const denied = accessFailure(code, message);

      if (denied) {
        return denied;
      }

      if (code === 'P0001') {
        if (message === 'DEPARTMENT_CHANGE_CONFLICT') {
          return { status: 'conflict' };
        }
        if (message === 'DEPARTMENT_SLUG_CONFLICT') {
          return { status: 'slug-conflict' };
        }
      }

      if (code === '22023') {
        switch (message) {
          case 'INVALID_DEPARTMENT_CHANGE':
            return { status: 'invalid' };
          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };
          case 'DEPARTMENT_NOT_FOUND':
            return { status: 'department-not-found' };
          case 'DEPARTMENT_REVISION_LIMIT':
            return { status: 'revision-limit' };
        }
      }

      return { status: 'outcome-unknown' };
    }

    const saved = staffDepartmentSchema.safeParse(result.data);

    if (!saved.success) {
      return { status: 'outcome-unknown' };
    }

    const department = saved.data;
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

    return { status: 'saved', data: department };
  } catch {
    // A lost response cannot prove that an attempted write was rolled back.
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
