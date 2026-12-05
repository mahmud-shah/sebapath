import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffInviteRevokeResult } from '../types/staff-invites';
import { staffInviteRevokeSchema } from '../utils/staff-invite.schema';
import { requestStaffInviteApi, type ErrorMappings } from './request-staff-invite-api';

type FailureStatus = Exclude<StaffInviteRevokeResult['status'], 'revoked'>;

const dataSchema = z.strictObject({ revoked: z.literal(true) });

const errorMappings: ErrorMappings<FailureStatus> = [
  [400, 'INVALID_STAFF_INVITE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [404, 'STAFF_INVITE_NOT_FOUND', 'invite-not-found'],
  [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
  [503, 'STAFF_INVITE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffInviteRevoke(
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffInviteRevokeResult> {
  const revoke = staffInviteRevokeSchema.safeParse(input);

  if (!revoke.success) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    return { status: 'invalid' };
  }

  const result = await requestStaffInviteApi(
    staffApiConfig.staffInviteRevokePath,
    { method: 'POST', body: revoke.data },
    dataSchema,
    errorMappings,
    signal,
  );

  if (result.status === 'ok') {
    return { status: 'revoked' };
  }

  return { status: result.status === 'failed' ? 'outcome-unknown' : result.status };
}
