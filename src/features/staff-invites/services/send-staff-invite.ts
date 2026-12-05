import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import type { StaffInviteLinkResult } from '../types/staff-invites';
import { inviteTokenPattern, staffInviteCreateSchema } from '../utils/staff-invite.schema';
import { requestStaffInviteApi, type ErrorMappings } from './request-staff-invite-api';

type FailureStatus = Exclude<StaffInviteLinkResult['status'], 'created'>;

const dataSchema = z.strictObject({
  inviteId: z.uuid().transform((value) => value.toLowerCase()),
  email: z.string().min(3),
  expiresAt: z.iso.datetime({ offset: true }),
  inviteUrl: z.string(),
});

const errorMappings: ErrorMappings<FailureStatus> = [
  [400, 'INVALID_STAFF_INVITE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [409, 'STAFF_ACCOUNT_EXISTS', 'account-exists'],
  [409, 'STAFF_INVITE_CONFLICT', 'conflict'],
  [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
  [503, 'STAFF_INVITE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

function isInviteUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.origin === window.location.origin &&
      url.pathname === staffInvitesConfig.pagePath &&
      url.search === '' &&
      inviteTokenPattern.test(url.hash.slice(1))
    );
  } catch {
    return false;
  }
}

export async function sendStaffInvite(
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffInviteLinkResult> {
  const invite = staffInviteCreateSchema.safeParse(input);

  if (!invite.success) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    return { status: 'invalid' };
  }

  const result = await requestStaffInviteApi(
    staffApiConfig.staffInvitesPath,
    { method: 'POST', body: invite.data },
    dataSchema,
    errorMappings,
    signal,
  );

  if (result.status !== 'ok') {
    return { status: result.status === 'failed' ? 'outcome-unknown' : result.status };
  }

  if (result.data.email !== invite.data.email || !isInviteUrl(result.data.inviteUrl)) {
    return { status: 'outcome-unknown' };
  }

  return { status: 'created', data: result.data };
}
