import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffHospitalRecordResult } from '../types/staff-hospital-record';
import {
  staffHospitalRecordQuerySchema,
  staffHospitalRecordResponseSchema,
} from '../utils/staff-hospital-record.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function loadStaffHospital(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffHospitalRecordResult> {
  const query = staffHospitalRecordQuerySchema.safeParse(input);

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
      .rpc('get_staff_hospital', {
        p_hospital_id: query.data.hospitalId,
      })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      if (result.error.code === '42501') {
        switch (result.error.message) {
          case 'AUTHENTICATION_REQUIRED':
            return { status: 'signed-out' };

          case 'MFA_REQUIRED':
            return { status: 'mfa-required' };

          case 'STAFF_ACCOUNT_UNAVAILABLE':
            return { status: 'account-unavailable' };

          case 'HOSPITAL_ACCESS_REQUIRED':
            return { status: 'forbidden' };
        }
      }

      if (result.error.code === '22023') {
        switch (result.error.message) {
          case 'INVALID_HOSPITAL_ID':
            return { status: 'invalid' };

          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };
        }
      }

      return { status: 'unavailable' };
    }

    const parsed = staffHospitalRecordResponseSchema.safeParse(result.data);

    if (
      !parsed.success ||
      parsed.data.user_id !== user.id.toLowerCase() ||
      parsed.data.hospital.hospital_id !== query.data.hospitalId
    ) {
      return { status: 'unavailable' };
    }

    return {
      status: 'resolved',
      data: parsed.data,
    };
  } catch {
    return { status: 'unavailable' };
  }
}
