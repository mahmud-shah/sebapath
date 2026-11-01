import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffHospitalsResult } from '../types/staff-hospitals-result';
import { staffHospitalsResponseSchema } from '../utils/staff-hospitals-response.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function loadStaffHospitals(
  cookies: StaffServerCookies,
): Promise<StaffHospitalsResult> {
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
      .rpc('get_staff_hospitals')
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

          case 'STAFF_ACCESS_REQUIRED':
            return { status: 'forbidden' };
        }
      }

      return { status: 'unavailable' };
    }

    const parsed = staffHospitalsResponseSchema.safeParse(result.data);

    if (!parsed.success || parsed.data.user_id !== user.id.toLowerCase()) {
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
