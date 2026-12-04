import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffInviteRevokeResult } from '../types/staff-invites';
import { mapStaffSessionError } from '../utils/map-staff-session-error';
import { staffInviteRevokeSchema } from '../utils/staff-invite.schema';
import { readStaffUserId } from './read-staff-user-id';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function revokeStaffInvite(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffInviteRevokeResult> {
  const parsed = staffInviteRevokeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  let writeAttempted = false;

  try {
    const client = createStaffServerClient(cookies);
    const user = await readStaffUserId(client);

    if (user.status !== 'signed-in') {
      return { status: user.status };
    }

    writeAttempted = true;

    const result = await client
      .rpc('revoke_staff_invite', {
        p_hospital_id: parsed.data.hospitalId,
        p_invite_id: parsed.data.inviteId,
      })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      const sessionFailure = mapStaffSessionError(result.error);

      if (sessionFailure) {
        return { status: sessionFailure };
      }

      if (result.error.code === '22023') {
        switch (result.error.message) {
          case 'INVALID_STAFF_INVITE':
            return { status: 'invalid' };

          case 'STAFF_INVITE_NOT_FOUND':
            return { status: 'invite-not-found' };
        }
      }

      return { status: 'outcome-unknown' };
    }

    return { status: 'revoked' };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
