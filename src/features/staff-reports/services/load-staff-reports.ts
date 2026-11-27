import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { staffApiConfig } from '@/shared/config/staff-api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffReportsResult } from '../types/staff-reports';
import { reportPageMatchesQuery } from '../utils/report-page-matches-query';
import { staffReportsQuerySchema, staffReportsResponseSchema } from '../utils/staff-report.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

export async function loadStaffReports(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffReportsResult> {
  const query = staffReportsQuerySchema.safeParse(input);

  if (!query.success) {
    return { status: 'invalid' };
  }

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

    const result = await client
      .rpc('get_staff_broker_reports', {
        p_hospital_id: query.data.hospitalId,
        p_status: query.data.status,
        p_before_created_at: query.data.before?.createdAt ?? null,
        p_before_report_id: query.data.before?.reportId ?? null,
        p_limit: staffApiConfig.brokerReportPageSize,
      })
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (result.error) {
      if (result.error.code === '42501') {
        switch (result.error.message) {
          case 'AUTHENTICATION_REQUIRED':
            return { status: 'signed-out' };

          case 'MFA_REQUIRED':
            return { status: 'mfa-required' };

          case 'STAFF_ACCOUNT_UNAVAILABLE':
            return { status: 'account-unavailable' };

          case 'HOSPITAL_ACCESS_REQUIRED':
            return { status: 'forbidden' };
        }
      }

      if (result.error.code === '22023') {
        switch (result.error.message) {
          case 'INVALID_HOSPITAL_ID':
          case 'INVALID_REPORT_QUERY':
            return { status: 'invalid' };

          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };
        }
      }

      return { status: 'unavailable' };
    }

    const parsed = staffReportsResponseSchema.safeParse(result.data);

    if (
      !parsed.success ||
      parsed.data.user_id !== user.id.toLowerCase() ||
      parsed.data.hospital_id !== query.data.hospitalId ||
      !reportPageMatchesQuery(parsed.data, query.data, staffApiConfig.brokerReportPageSize)
    ) {
      return { status: 'unavailable' };
    }

    return { status: 'resolved', data: parsed.data };
  } catch {
    return { status: 'unavailable' };
  }
}
