import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createServiceSupabaseClient } from '@/shared/lib/supabase/create-service-supabase-client';

import type { StaffInviteOpenResult } from '../types/staff-invites';
import { hashInviteToken } from '../utils/invite-token';
import { openedStaffInviteSchema, staffInviteOpenSchema } from '../utils/staff-invite.schema';

export async function openStaffInvite(input: unknown): Promise<StaffInviteOpenResult> {
  const parsed = staffInviteOpenSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  try {
    const result = await createServiceSupabaseClient()
      .rpc('get_staff_invite_by_token', { p_token_hash: hashInviteToken(parsed.data.token) })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      return {
        status:
          result.error.code === '22023' && result.error.message === 'STAFF_INVITE_UNAVAILABLE'
            ? 'invite-unavailable'
            : 'unavailable',
      };
    }

    const invite = openedStaffInviteSchema.safeParse(result.data);

    if (!invite.success) {
      return { status: 'unavailable' };
    }

    return {
      status: 'opened',
      data: {
        email: invite.data.email,
        expiresAt: invite.data.expires_at,
        hospitalNameBn: invite.data.hospital_name_bn,
        hospitalNameEn: invite.data.hospital_name_en,
      },
    };
  } catch {
    return { status: 'unavailable' };
  }
}
