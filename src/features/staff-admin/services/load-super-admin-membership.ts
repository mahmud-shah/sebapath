import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { SuperAdminMembershipResult } from '../types/super-admin-membership-result';
import {
  superAdminMembershipQuerySchema,
  superAdminMembershipSchema,
} from '../utils/super-admin-membership.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function mapLookupError(error: { code: string; message: string }): SuperAdminMembershipResult {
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

  if (error.code === '22023' && error.message === 'INVALID_MEMBERSHIP_QUERY') {
    return { status: 'invalid' };
  }

  return { status: 'unavailable' };
}

export async function loadSuperAdminMembership(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<SuperAdminMembershipResult> {
  const query = superAdminMembershipQuerySchema.safeParse(input);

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

    const accessResult = await client
      .rpc('get_staff_access')
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (accessResult.error) {
      return mapLookupError(accessResult.error);
    }

    const access = staffAccessSchema.safeParse(accessResult.data);

    if (!access.success || access.data.user_id !== user.id) {
      return { status: 'unavailable' };
    }

    if (access.data.role !== 'super-admin') {
      return { status: 'forbidden' };
    }

    const result = await client
      .rpc('get_super_admin_membership', {
        p_user_id: query.data.userId,
      })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      return mapLookupError(result.error);
    }

    const membership = superAdminMembershipSchema.safeParse(result.data);

    if (!membership.success || membership.data.user_id !== query.data.userId) {
      return { status: 'unavailable' };
    }

    return {
      status: 'resolved',
      data: membership.data,
    };
  } catch {
    return { status: 'unavailable' };
  }
}
