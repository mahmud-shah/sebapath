import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffUserLookupResult } from '../types/hospital-admin-directory';
import {
  staffUserLookupResponseSchema,
  staffUserLookupSchema,
} from '../utils/hospital-admin-directory.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function mapError(error: { code: string; message: string }): StaffUserLookupResult {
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
      case 'INVALID_EMAIL':
        return { status: 'invalid' };
      case 'STAFF_EMAIL_AMBIGUOUS':
        return { status: 'ambiguous' };
    }
  }

  return { status: 'unavailable' };
}

export async function findStaffUser(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffUserLookupResult> {
  const query = staffUserLookupSchema.safeParse(input);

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
      .rpc('find_staff_user_by_email', { p_email: query.data.email })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      return mapError(result.error);
    }

    const parsed = staffUserLookupResponseSchema.safeParse(result.data);

    if (!parsed.success || parsed.data.email !== query.data.email) {
      return { status: 'unavailable' };
    }

    return { status: 'resolved', data: parsed.data };
  } catch {
    return { status: 'unavailable' };
  }
}
