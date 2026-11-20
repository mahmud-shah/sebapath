import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffNoticeSaveResult } from '../types/staff-notice-save-result';
import { savedNoticeMatchesChange } from '../utils/saved-notice-matches-change';
import { staffNoticeChangeSchema, staffNoticeSchema } from '../utils/staff-notice.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function accessFailure(code: string, message: string): StaffNoticeSaveResult | null {
  if (code !== '42501') {
    return null;
  }

  switch (message) {
    case 'AUTHENTICATION_REQUIRED':
      return { status: 'signed-out' };
    case 'MFA_REQUIRED':
      return { status: 'mfa-required' };
    case 'STAFF_ACCOUNT_UNAVAILABLE':
      return { status: 'account-unavailable' };
    case 'HOSPITAL_ACCESS_REQUIRED':
      return { status: 'forbidden' };
    default:
      return null;
  }
}

export async function saveStaffNotice(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffNoticeSaveResult> {
  const parsed = staffNoticeChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  let writeAttempted = false;

  try {
    const client = createStaffServerClient(cookies);
    const userResult = await client.auth.getUser();

    if (userResult.error) {
      return {
        status: userResult.error.name === 'AuthSessionMissingError' ? 'signed-out' : 'unavailable',
      };
    }

    const user = userResult.data.user;

    if (!user || user.is_anonymous) {
      return { status: 'signed-out' };
    }

    const accessResult = await client
      .rpc('get_staff_access')
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (accessResult.error) {
      return (
        accessFailure(accessResult.error.code, accessResult.error.message) ?? {
          status: 'unavailable',
        }
      );
    }

    const access = staffAccessSchema.safeParse(accessResult.data);

    if (!access.success || access.data.user_id.toLowerCase() !== user.id.toLowerCase()) {
      return { status: 'unavailable' };
    }

    const change = parsed.data;
    const authorized =
      access.data.role === 'super-admin' ||
      (access.data.role === 'hospital-admin' &&
        access.data.hospital_ids.some((id) => id.toLowerCase() === change.hospitalId));

    if (!authorized) {
      return { status: 'forbidden' };
    }

    const signal = AbortSignal.timeout(apiConfig.databaseTimeoutMs);
    writeAttempted = true;

    const result = await client
      .rpc('save_staff_notice', {
        p_hospital_id: change.hospitalId,
        p_notice_id: change.noticeId,
        p_test_id: change.testId,
        p_room_id: change.roomId,
        p_title_bn: change.titleBn,
        p_title_en: change.titleEn,
        p_message_bn: change.messageBn,
        p_message_en: change.messageEn,
        p_notice_type: change.noticeType,
        p_starts_at: change.startsAt,
        p_ends_at: change.endsAt,
        p_is_active: change.isActive,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      const { code, message } = result.error;
      const denied = accessFailure(code, message);

      if (denied) {
        return denied;
      }

      if (code === 'P0001' && message === 'NOTICE_CHANGE_CONFLICT') {
        return { status: 'conflict' };
      }

      if (code === '22023') {
        switch (message) {
          case 'INVALID_NOTICE_CHANGE':
            return { status: 'invalid' };
          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };
          case 'NOTICE_NOT_FOUND':
            return { status: 'notice-not-found' };
          case 'TEST_NOT_FOUND':
            return { status: 'test-not-found' };
          case 'ROOM_NOT_FOUND':
            return { status: 'room-not-found' };
          case 'NOTICE_REVISION_LIMIT':
            return { status: 'revision-limit' };
        }
      }

      return { status: 'outcome-unknown' };
    }

    const saved = staffNoticeSchema.safeParse(result.data);

    if (!saved.success) {
      return { status: 'outcome-unknown' };
    }

    const notice = saved.data;
    const previousRevision = change.expectedRevision;
    const validRevision =
      previousRevision === null
        ? notice.revision === 0
        : notice.revision === previousRevision ||
          (previousRevision < Number.MAX_SAFE_INTEGER && notice.revision === previousRevision + 1);

    if (!validRevision || !savedNoticeMatchesChange(notice, change)) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'saved', data: notice };
  } catch {
    // A lost response cannot prove that an attempted write was rolled back.
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
