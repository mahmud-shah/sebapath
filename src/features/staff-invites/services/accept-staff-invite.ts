import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createServiceSupabaseClient } from '@/shared/lib/supabase/create-service-supabase-client';

import type { StaffInviteAcceptResult } from '../types/staff-invites';
import { hashInviteToken } from '../utils/invite-token';
import { openedStaffInviteSchema, staffInviteAcceptSchema } from '../utils/staff-invite.schema';

const accountExistsCodes: ReadonlySet<string> = new Set(['email_exists', 'user_already_exists']);

export async function acceptStaffInvite(input: unknown): Promise<StaffInviteAcceptResult> {
  const parsed = staffInviteAcceptSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const tokenHash = hashInviteToken(parsed.data.token);
  let userId: string | null = null;

  try {
    const client = createServiceSupabaseClient();

    const opened = await client
      .rpc('get_staff_invite_by_token', { p_token_hash: tokenHash })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (opened.error) {
      return {
        status:
          opened.error.code === '22023' && opened.error.message === 'STAFF_INVITE_UNAVAILABLE'
            ? 'invite-unavailable'
            : 'unavailable',
      };
    }

    const invite = openedStaffInviteSchema.safeParse(opened.data);

    if (!invite.success) {
      return { status: 'unavailable' };
    }

    const created = await client.auth.admin.createUser({
      email: invite.data.email,
      password: parsed.data.password,
      email_confirm: true,
    });

    if (created.error) {
      if (created.error.code && accountExistsCodes.has(created.error.code)) {
        return { status: 'account-exists' };
      }

      return { status: created.error.code === 'weak_password' ? 'weak-password' : 'unavailable' };
    }

    userId = created.data.user.id;

    const completed = await client
      .rpc('complete_staff_invite', { p_token_hash: tokenHash, p_user_id: userId })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (completed.error) {
      // The database refused the invite, so the new account would have no role.
      await client.auth.admin.deleteUser(userId);

      return {
        status:
          completed.error.code === '22023' && completed.error.message === 'STAFF_INVITE_UNAVAILABLE'
            ? 'invite-unavailable'
            : 'unavailable',
      };
    }

    if (completed.data !== invite.data.hospital_id) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'accepted' };
  } catch {
    return { status: userId === null ? 'unavailable' : 'outcome-unknown' };
  }
}
