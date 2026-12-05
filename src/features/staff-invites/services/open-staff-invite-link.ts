import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffInviteOpenResult } from '../types/staff-invites';
import { staffInviteOpenSchema } from '../utils/staff-invite.schema';
import { requestStaffInviteApi, type ErrorMappings } from './request-staff-invite-api';

type FailureStatus = Exclude<StaffInviteOpenResult['status'], 'opened'>;

const dataSchema = z.strictObject({
  email: z.string().min(3),
  expiresAt: z.iso.datetime({ offset: true }),
  hospitalNameBn: z.string().min(1),
  hospitalNameEn: z.string().min(1),
});

const errorMappings: ErrorMappings<FailureStatus> = [
  [400, 'INVALID_STAFF_INVITE', 'invalid'],
  [410, 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
  [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
];

export async function openStaffInviteLink(
  input: unknown,
  signal?: AbortSignal,
): Promise<StaffInviteOpenResult> {
  const open = staffInviteOpenSchema.safeParse(input);

  if (!open.success) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    return { status: 'invalid' };
  }

  const result = await requestStaffInviteApi(
    staffApiConfig.staffInviteOpenPath,
    { method: 'POST', body: open.data },
    dataSchema,
    errorMappings,
    signal,
  );

  if (result.status === 'ok') {
    return { status: 'opened', data: result.data };
  }

  return { status: result.status === 'failed' ? 'unavailable' : result.status };
}
