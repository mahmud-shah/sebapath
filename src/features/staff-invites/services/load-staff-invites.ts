import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffInvitesResult } from '../types/staff-invites';
import { mapStaffSessionError } from '../utils/map-staff-session-error';
import { staffInvitesQuerySchema, staffInvitesResponseSchema } from '../utils/staff-invite.schema';
import { readStaffUserId } from './read-staff-user-id';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function loadStaffInvites(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffInvitesResult> {
  const query = staffInvitesQuerySchema.safeParse(input);

  if (!query.success) {
    return { status: 'invalid' };
  }

  try {
    const client = createStaffServerClient(cookies);
    const user = await readStaffUserId(client);

    if (user.status !== 'signed-in') {
      return { status: user.status };
    }

    const result = await client
      .rpc('get_staff_invites', { p_hospital_id: query.data.hospitalId })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      const sessionFailure = mapStaffSessionError(result.error);

      if (sessionFailure) {
        return { status: sessionFailure };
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

    const parsed = staffInvitesResponseSchema.safeParse(result.data);

    if (
      !parsed.success ||
      parsed.data.user_id !== user.userId ||
      parsed.data.hospital_id !== query.data.hospitalId
    ) {
      return { status: 'unavailable' };
    }

    return { status: 'resolved', data: parsed.data.invites };
  } catch {
    return { status: 'unavailable' };
  }
}
