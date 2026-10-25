'use client';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffMfaVerificationResult } from '../types/staff-mfa-verification-result';
import { staffMfaVerificationSchema } from '../utils/staff-mfa-verification.schema';

export async function verifyStaffMfa(input: unknown): Promise<StaffMfaVerificationResult> {
  const parsed = staffMfaVerificationSchema.safeParse(input);

  if (!parsed.success) {
    return {
      status: 'error',
      kind: 'invalid-input',
    };
  }

  try {
    const client = createStaffBrowserClient();
    const verification = await client.auth.mfa.challengeAndVerify(parsed.data);

    if (verification.error) {
      if (verification.error.status === 429) {
        return {
          status: 'error',
          kind: 'rate-limited',
        };
      }

      if (verification.error.status !== undefined && verification.error.status >= 500) {
        return {
          status: 'error',
          kind: 'unavailable',
        };
      }

      return {
        status: 'error',
        kind: 'rejected',
      };
    }

    if (!verification.data) {
      return {
        status: 'error',
        kind: 'unavailable',
      };
    }

    const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();

    if (assurance.error || assurance.data?.currentLevel !== 'aal2') {
      return {
        status: 'error',
        kind: 'unavailable',
      };
    }

    return {
      status: 'verified',
    };
  } catch {
    return {
      status: 'error',
      kind: 'unavailable',
    };
  }
}
