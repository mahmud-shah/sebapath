import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { timestampMicroseconds } from '@/features/staff-notices/utils/notice-time';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffHospitalSaveResult } from '../types/staff-hospital-record';
import { savedHospitalMatchesChange } from '../utils/saved-hospital-matches-change';
import {
  staffHospitalChangeSchema,
  staffHospitalRecordSchema,
} from '../utils/staff-hospital-record.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function accessFailure(code: string, message: string): StaffHospitalSaveResult | null {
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
    case 'SUPER_ADMIN_REQUIRED':
      return { status: 'forbidden' };
    default:
      return null;
  }
}

function saveFailure(code: string, message: string): StaffHospitalSaveResult {
  const denied = accessFailure(code, message);

  if (denied) {
    return denied;
  }

  if (code === 'P0001') {
    switch (message) {
      case 'HOSPITAL_CHANGE_CONFLICT':
        return { status: 'conflict' };
      case 'HOSPITAL_SLUG_CONFLICT':
        return { status: 'slug-conflict' };
    }
  }

  if (code === '22023') {
    switch (message) {
      case 'INVALID_HOSPITAL_CHANGE':
        return { status: 'invalid' };
      case 'HOSPITAL_NOT_FOUND':
        return { status: 'hospital-not-found' };
      case 'HOSPITAL_REVISION_LIMIT':
        return { status: 'revision-limit' };
    }
  }

  return { status: 'outcome-unknown' };
}

export async function saveStaffHospital(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffHospitalSaveResult> {
  const parsed = staffHospitalChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;

  if (change.mapVerifiedAt !== null && timestampMicroseconds(change.mapVerifiedAt) === null) {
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

    if (access.data.role !== 'super-admin') {
      return { status: 'forbidden' };
    }

    const signal = AbortSignal.timeout(apiConfig.databaseTimeoutMs);
    writeAttempted = true;

    const result = await client
      .rpc('save_staff_hospital', {
        p_hospital_id: change.hospitalId,
        p_slug: change.slug,
        p_name_bn: change.nameBn,
        p_name_en: change.nameEn,
        p_helpline: change.helpline,
        p_helpline_verified: change.helplineVerified,
        p_map_latitude: change.mapLatitude,
        p_map_longitude: change.mapLongitude,
        p_map_target_type: change.mapTargetType,
        p_map_verified_at: change.mapVerifiedAt,
        p_is_demo: change.isDemo,
        p_is_active: change.isActive,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      return saveFailure(result.error.code, result.error.message);
    }

    const saved = staffHospitalRecordSchema.safeParse(result.data);

    if (!saved.success || !savedHospitalMatchesChange(saved.data, change)) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'saved', data: saved.data };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
