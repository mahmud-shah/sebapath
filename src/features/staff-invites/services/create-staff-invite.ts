import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffInviteCreateResult } from '../types/staff-invites';
import { createInviteToken, hashInviteToken } from '../utils/invite-token';
import { mapStaffSessionError } from '../utils/map-staff-session-error';
import { createdStaffInviteSchema, staffInviteCreateSchema } from '../utils/staff-invite.schema';
import { readStaffUserId } from './read-staff-user-id';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function createStaffInvite(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffInviteCreateResult> {
  const parsed = staffInviteCreateSchema.safeParse(input);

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

    const token = createInviteToken();

    writeAttempted = true;

    const result = await client
      .rpc('create_staff_invite', {
        p_email: parsed.data.email,
        p_hospital_id: parsed.data.hospitalId,
        p_token_hash: hashInviteToken(token),
      })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      const sessionFailure = mapStaffSessionError(result.error);

      if (sessionFailure) {
        return { status: sessionFailure };
      }

      const { code, message } = result.error;

      if (code === '22023') {
        switch (message) {
          case 'INVALID_EMAIL':
          case 'INVALID_STAFF_INVITE':
            return { status: 'invalid' };

          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };

          case 'STAFF_ACCOUNT_EXISTS':
            return { status: 'account-exists' };
        }
      }

      if (code === 'P0001' && message === 'STAFF_INVITE_CONFLICT') {
        return { status: 'conflict' };
      }

      return { status: 'outcome-unknown' };
    }

    const created = createdStaffInviteSchema.safeParse(result.data);

    if (
      !created.success ||
      created.data.user_id !== user.userId ||
      created.data.hospital_id !== parsed.data.hospitalId ||
      created.data.email !== parsed.data.email
    ) {
      return { status: 'outcome-unknown' };
    }

    return {
      status: 'created',
      data: {
        inviteId: created.data.invite_id,
        email: created.data.email,
        expiresAt: created.data.expires_at,
        token,
      },
    };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
