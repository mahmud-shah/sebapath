import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffAccessResult } from '../types/staff-access-result';
import { staffAccessSchema } from '../utils/staff-access.schema';

type StaffAccessCookies = Parameters<typeof createStaffServerClient>[0];

export async function loadStaffAccess(cookies: StaffAccessCookies): Promise<StaffAccessResult> {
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
      .rpc('get_staff_access')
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
        }
      }

      return { status: 'unavailable' };
    }

    const parsed = staffAccessSchema.safeParse(result.data);

    if (!parsed.success || parsed.data.user_id !== user.id) {
      return { status: 'unavailable' };
    }

    return {
      status: 'resolved',
      access: parsed.data,
    };
  } catch {
    return { status: 'unavailable' };
  }
}
