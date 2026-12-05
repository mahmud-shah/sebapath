import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffInviteAcceptResult } from '../types/staff-invites';
import { staffInviteAcceptSchema } from '../utils/staff-invite.schema';
import { requestStaffInviteApi, type ErrorMappings } from './request-staff-invite-api';

type FailureStatus = Exclude<StaffInviteAcceptResult['status'], 'accepted'>;

const dataSchema = z.strictObject({ accepted: z.literal(true) });

const errorMappings: ErrorMappings<FailureStatus> = [
  [400, 'INVALID_STAFF_INVITE', 'invalid'],
  [410, 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
  [409, 'STAFF_ACCOUNT_EXISTS', 'account-exists'],
  [422, 'WEAK_PASSWORD', 'weak-password'],
  [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
  [503, 'STAFF_INVITE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

export async function sendStaffInviteAcceptance(
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffInviteAcceptResult> {
  const acceptance = staffInviteAcceptSchema.safeParse(input);

  if (!acceptance.success) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    return { status: 'invalid' };
  }

  const result = await requestStaffInviteApi(
    staffApiConfig.staffInviteAcceptPath,
    { method: 'POST', body: acceptance.data },
    dataSchema,
    errorMappings,
    signal,
  );

  if (result.status === 'ok') {
    return { status: 'accepted' };
  }

  return { status: result.status === 'failed' ? 'outcome-unknown' : result.status };
}
