import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffReportChangeResult } from '../types/staff-reports';
import { savedReportMatchesChange } from '../utils/saved-report-matches-change';
import { savedStaffReportSchema, staffReportChangeSchema } from '../utils/staff-report.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function accessFailure(code: string, message: string): StaffReportChangeResult | null {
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

export async function saveStaffReportStatus(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffReportChangeResult> {
  const parsed = staffReportChangeSchema.safeParse(input);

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
      .rpc('set_staff_broker_report_status', {
        p_hospital_id: change.hospitalId,
        p_report_id: change.reportId,
        p_status: change.status,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      const { code, message } = result.error;
      const denied = accessFailure(code, message);

      if (denied) {
        return denied;
      }

      if (code === 'P0001' && message === 'REPORT_CHANGE_CONFLICT') {
        return { status: 'conflict' };
      }

      if (code === '22023') {
        switch (message) {
          case 'INVALID_REPORT_CHANGE':
            return { status: 'invalid' };
          case 'REPORT_NOT_FOUND':
            return { status: 'report-not-found' };
          case 'REPORT_REVISION_LIMIT':
            return { status: 'revision-limit' };
        }
      }

      return { status: 'outcome-unknown' };
    }

    const saved = savedStaffReportSchema.safeParse(result.data);

    if (!saved.success || !savedReportMatchesChange(saved.data, change)) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'saved', data: saved.data };
  } catch {
    // A lost response cannot prove that an attempted write was rolled back.
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
