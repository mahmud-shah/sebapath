import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffTestAliasesResult } from '../types/staff-test-aliases';
import {
  staffTestAliasesQuerySchema,
  staffTestAliasesResponseSchema,
} from '../utils/staff-test-aliases.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function loadStaffTestAliases(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffTestAliasesResult> {
  const query = staffTestAliasesQuerySchema.safeParse(input);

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
      .rpc('get_staff_test_aliases', {
        p_hospital_id: query.data.hospitalId,
        p_test_id: query.data.testId,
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
          case 'INVALID_TEST_ALIASES_QUERY':
            return { status: 'invalid' };

          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };

          case 'TEST_NOT_FOUND':
            return { status: 'test-not-found' };
        }
      }

      return { status: 'unavailable' };
    }

    const parsed = staffTestAliasesResponseSchema.safeParse(result.data);

    if (
      !parsed.success ||
      parsed.data.user_id !== user.id.toLowerCase() ||
      parsed.data.hospital_id !== query.data.hospitalId ||
      parsed.data.test_id !== query.data.testId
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
