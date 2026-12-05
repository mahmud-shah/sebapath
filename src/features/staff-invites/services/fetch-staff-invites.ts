import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import type { StaffInvitesResult } from '../types/staff-invites';
import { pendingStaffInviteSchema, staffInvitesQuerySchema } from '../utils/staff-invite.schema';
import { requestStaffInviteApi, type ErrorMappings } from './request-staff-invite-api';

type FailureStatus = Exclude<StaffInvitesResult['status'], 'resolved'>;

const dataSchema = z.strictObject({
  invites: z.array(pendingStaffInviteSchema).max(staffInvitesConfig.maxListedInvites),
});

const errorMappings: ErrorMappings<FailureStatus> = [
  [400, 'INVALID_STAFF_INVITE_QUERY', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
];

export async function fetchStaffInvites(
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffInvitesResult> {
  const query = staffInvitesQuerySchema.safeParse(input);

  if (!query.success) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    return { status: 'invalid' };
  }

  const params = new URLSearchParams({ hospitalId: query.data.hospitalId });
  const result = await requestStaffInviteApi(
    `${staffApiConfig.staffInvitesPath}?${params.toString()}`,
    { method: 'GET' },
    dataSchema,
    errorMappings,
    signal,
  );

  if (result.status === 'ok') {
    return { status: 'resolved', data: result.data.invites };
  }

  return { status: result.status === 'failed' ? 'unavailable' : result.status };
}
