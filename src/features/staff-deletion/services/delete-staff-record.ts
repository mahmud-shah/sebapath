import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { readStaffUserId } from '@/features/staff-invites/services/read-staff-user-id';
import { mapStaffSessionError } from '@/features/staff-invites/utils/map-staff-session-error';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type {
  StaffDeletionKind,
  StaffDeletionResult,
  StaffDeletionTarget,
} from '../types/staff-deletion';
import {
  staffDeletionDatabaseOutcomeSchema,
  staffDeletionTargetSchema,
} from '../utils/staff-deletion.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];
type StaffClient = ReturnType<typeof createStaffServerClient>;

const recordErrorNames = {
  hospital: 'HOSPITAL',
  department: 'DEPARTMENT',
  room: 'ROOM',
  test: 'TEST',
  'checklist-item': 'CHECKLIST_ITEM',
  notice: 'NOTICE',
} as const satisfies Record<StaffDeletionKind, string>;

function requestDeletion(
  client: StaffClient,
  kind: StaffDeletionKind,
  target: StaffDeletionTarget,
  signal: AbortSignal,
) {
  const hospital = {
    p_hospital_id: target.hospitalId,
    p_expected_revision: target.expectedRevision,
  };

  switch (kind) {
    case 'hospital':
      return client.rpc('delete_staff_hospital', hospital).abortSignal(signal);
    case 'department':
      return client
        .rpc('delete_staff_department', { ...hospital, p_department_id: target.recordId })
        .abortSignal(signal);
    case 'room':
      return client
        .rpc('delete_staff_room', { ...hospital, p_room_id: target.recordId })
        .abortSignal(signal);
    case 'test':
      return client
        .rpc('delete_staff_test', { ...hospital, p_test_id: target.recordId })
        .abortSignal(signal);
    case 'checklist-item':
      return client
        .rpc('delete_staff_checklist_item', { ...hospital, p_item_id: target.recordId })
        .abortSignal(signal);
    case 'notice':
      return client
        .rpc('delete_staff_notice', { ...hospital, p_notice_id: target.recordId })
        .abortSignal(signal);
  }
}

function mapDeletionError(
  kind: StaffDeletionKind,
  error: Readonly<{ code?: string; message: string }>,
): StaffDeletionResult {
  const sessionFailure = mapStaffSessionError(error);

  if (sessionFailure) {
    return { status: sessionFailure };
  }

  const name = recordErrorNames[kind];

  if (error.code === '22023') {
    if (error.message === `INVALID_${name}_DELETION`) {
      return { status: 'invalid' };
    }

    if (error.message === 'HOSPITAL_NOT_FOUND' || error.message === `${name}_NOT_FOUND`) {
      return { status: 'not-found' };
    }
  }

  if (error.code === 'P0001' && error.message === `${name}_CHANGE_CONFLICT`) {
    return { status: 'conflict' };
  }

  return { status: 'outcome-unknown' };
}

export async function deleteStaffRecord(
  cookies: StaffServerCookies,
  kind: StaffDeletionKind,
  input: unknown,
): Promise<StaffDeletionResult> {
  const parsed = staffDeletionTargetSchema.safeParse(input);

  if (!parsed.success || (kind === 'hospital' && parsed.data.recordId !== parsed.data.hospitalId)) {
    return { status: 'invalid' };
  }

  let writeAttempted = false;

  try {
    const client = createStaffServerClient(cookies);
    const user = await readStaffUserId(client);

    if (user.status !== 'signed-in') {
      return { status: user.status };
    }

    const accessResult = await client
      .rpc('get_staff_access')
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (accessResult.error) {
      return { status: mapStaffSessionError(accessResult.error) ?? 'unavailable' };
    }

    const access = staffAccessSchema.safeParse(accessResult.data);

    if (!access.success || access.data.user_id.toLowerCase() !== user.userId) {
      return { status: 'unavailable' };
    }

    if (access.data.role !== 'super-admin') {
      return { status: 'forbidden' };
    }

    writeAttempted = true;

    const result = await requestDeletion(
      client,
      kind,
      parsed.data,
      AbortSignal.timeout(apiConfig.databaseTimeoutMs),
    );

    if (result.error) {
      return mapDeletionError(kind, result.error);
    }

    const outcome = staffDeletionDatabaseOutcomeSchema.safeParse(result.data);

    return outcome.success ? outcome.data : { status: 'outcome-unknown' };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
