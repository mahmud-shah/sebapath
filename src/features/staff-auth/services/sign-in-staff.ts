'use client';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffSignInResult } from '../types/staff-sign-in-result';
import { staffSignInSchema } from '../utils/staff-sign-in.schema';

export async function signInStaff(input: unknown): Promise<StaffSignInResult> {
  const parsed = staffSignInSchema.safeParse(input);

  if (!parsed.success) {
    return {
      status: 'error',
      kind: 'invalid-input',
    };
  }

  try {
    const client = createStaffBrowserClient();
    const { data, error } = await client.auth.signInWithPassword(parsed.data);

    if (error) {
      if (error.status === 429) {
        return {
          status: 'error',
          kind: 'rate-limited',
        };
      }

      if (
        error.name === 'AuthRetryableFetchError' ||
        error.status === 0 ||
        (error.status !== undefined && error.status >= 500)
      ) {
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

    if (!data.user || !data.session) {
      return {
        status: 'error',
        kind: 'unavailable',
      };
    }

    return {
      status: 'signed-in',
    };
  } catch {
    return {
      status: 'error',
      kind: 'unavailable',
    };
  }
}
