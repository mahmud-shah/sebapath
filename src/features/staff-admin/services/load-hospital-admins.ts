import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { HospitalAdminsResult } from '../types/hospital-admin-directory';
import {
  hospitalAdminsQuerySchema,
  hospitalAdminsResponseSchema,
} from '../utils/hospital-admin-directory.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function mapError(error: { code: string; message: string }): HospitalAdminsResult {
  if (error.code === '42501') {
    switch (error.message) {
      case 'AUTHENTICATION_REQUIRED':
        return { status: 'signed-out' };
      case 'MFA_REQUIRED':
        return { status: 'mfa-required' };
      case 'STAFF_ACCOUNT_UNAVAILABLE':
        return { status: 'account-unavailable' };
      case 'SUPER_ADMIN_REQUIRED':
        return { status: 'forbidden' };
    }
  }

  if (error.code === '22023') {
    switch (error.message) {
      case 'INVALID_HOSPITAL_ID':
        return { status: 'invalid' };
      case 'HOSPITAL_NOT_FOUND':
        return { status: 'hospital-not-found' };
    }
  }

  return { status: 'unavailable' };
}

export async function loadHospitalAdmins(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<HospitalAdminsResult> {
  const query = hospitalAdminsQuerySchema.safeParse(input);

  if (!query.success) {
    return { status: 'invalid' };
  }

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

    const result = await client
      .rpc('get_hospital_admins', { p_hospital_id: query.data.hospitalId })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      return mapError(result.error);
    }

    const parsed = hospitalAdminsResponseSchema.safeParse(result.data);

    if (
      !parsed.success ||
      parsed.data.user_id !== user.id.toLowerCase() ||
      parsed.data.hospital_id !== query.data.hospitalId
    ) {
      return { status: 'unavailable' };
    }

    return { status: 'resolved', data: parsed.data };
  } catch {
    return { status: 'unavailable' };
  }
}
