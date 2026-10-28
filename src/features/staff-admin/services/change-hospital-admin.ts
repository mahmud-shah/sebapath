import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { HospitalAdminChangeResult } from '../types/hospital-admin-change-result';
import { hospitalAdminChangeSchema } from '../utils/hospital-admin-change.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function changeHospitalAdmin(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<HospitalAdminChangeResult> {
  const parsed = hospitalAdminChangeSchema.safeParse(input);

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
      if (accessResult.error.code === '42501') {
        switch (accessResult.error.message) {
          case 'AUTHENTICATION_REQUIRED':
            return { status: 'signed-out' };

          case 'MFA_REQUIRED':
            return { status: 'mfa-required' };

          case 'STAFF_ACCOUNT_UNAVAILABLE':
            return { status: 'account-unavailable' };
        }
      }

      return { status: 'unavailable' };
    }

    const access = staffAccessSchema.safeParse(accessResult.data);

    if (!access.success || access.data.user_id !== user.id) {
      return { status: 'unavailable' };
    }

    if (access.data.role !== 'super-admin') {
      return { status: 'forbidden' };
    }

    const change = parsed.data;
    const signal = AbortSignal.timeout(apiConfig.databaseTimeoutMs);

    writeAttempted = true;

    const result = await client
      .rpc('set_hospital_admin_status', {
        p_hospital_id: change.hospitalId,
        p_user_id: change.userId,
        p_is_active: change.isActive,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      const { code, message } = result.error;

      if (code === '42501' && message === 'SUPER_ADMIN_REQUIRED') {
        return { status: 'forbidden' };
      }

      if (code === 'P0001' && message === 'ROLE_CHANGE_CONFLICT') {
        return { status: 'conflict' };
      }

      if (code === '22023') {
        switch (message) {
          case 'INVALID_ROLE_CHANGE':
            return { status: 'invalid' };

          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };

          case 'HOSPITAL_ADMIN_NOT_FOUND':
            return { status: 'membership-not-found' };

          case 'ADMIN_USER_NOT_ELIGIBLE':
            return { status: 'user-not-eligible' };
        }
      }

      return { status: 'outcome-unknown' };
    }

    if (typeof result.data !== 'number' || !Number.isSafeInteger(result.data) || result.data < 0) {
      return { status: 'outcome-unknown' };
    }

    const previousRevision = change.expectedRevision;
    const validRevision =
      previousRevision === null
        ? result.data === 0
        : result.data === previousRevision ||
          (previousRevision < Number.MAX_SAFE_INTEGER && result.data === previousRevision + 1);

    if (!validRevision) {
      return { status: 'outcome-unknown' };
    }

    return {
      status: 'saved',
      revision: result.data,
    };
  } catch {
    return {
      status: writeAttempted ? 'outcome-unknown' : 'unavailable',
    };
  }
}
