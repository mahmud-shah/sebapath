'use client';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffMfaEnrollmentResult } from '../types/staff-mfa-enrollment-result';

export async function enrollStaffMfa(): Promise<StaffMfaEnrollmentResult> {
  try {
    const client = createStaffBrowserClient();
    const userResult = await client.auth.getUser();

    if (userResult.error) {
      return {
        status: 'error',
        kind: userResult.error.name === 'AuthSessionMissingError' ? 'signed-out' : 'unavailable',
      };
    }

    if (!userResult.data.user || userResult.data.user.is_anonymous) {
      return {
        status: 'error',
        kind: 'signed-out',
      };
    }

    const factors = await client.auth.mfa.listFactors();

    if (factors.error || !factors.data) {
      return {
        status: 'error',
        kind: 'unavailable',
      };
    }

    if (factors.data.all.some((factor) => factor.status === 'verified')) {
      return {
        status: 'existing-factor',
      };
    }

    if (factors.data.all.length > 0) {
      return {
        status: 'unfinished-enrollment',
      };
    }

    const enrollment = await client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Sebapath staff',
    });

    if (enrollment.error) {
      return {
        status: 'error',
        kind: enrollment.error.status === 429 ? 'rate-limited' : 'unavailable',
      };
    }

    const data = enrollment.data;

    if (!data || data.type !== 'totp' || !data.id || !data.totp.qr_code || !data.totp.secret) {
      return {
        status: 'error',
        kind: 'unavailable',
      };
    }

    return {
      status: 'enrollment-created',
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    };
  } catch {
    return {
      status: 'error',
      kind: 'unavailable',
    };
  }
}
