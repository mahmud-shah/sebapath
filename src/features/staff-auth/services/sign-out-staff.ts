'use client';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffSignOutResult } from '../types/staff-sign-out-result';

export async function signOutStaff(): Promise<StaffSignOutResult> {
  try {
    const client = createStaffBrowserClient();
    const { error } = await client.auth.signOut({ scope: 'local' });

    if (error) {
      return { status: 'error', kind: 'unavailable' };
    }

    return { status: 'signed-out' };
  } catch {
    return { status: 'error', kind: 'unavailable' };
  }
}
