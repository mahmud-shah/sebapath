import 'server-only';

import type { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

type StaffClient = ReturnType<typeof createStaffServerClient>;

export type StaffUserIdResult =
  | Readonly<{ status: 'signed-in'; userId: string }>
  | Readonly<{ status: 'signed-out' | 'unavailable' }>;

export async function readStaffUserId(client: StaffClient): Promise<StaffUserIdResult> {
  const result = await client.auth.getUser();

  if (result.error) {
    return {
      status: result.error.name === 'AuthSessionMissingError' ? 'signed-out' : 'unavailable',
    };
  }

  const user = result.data.user;

  if (!user || user.is_anonymous) {
    return { status: 'signed-out' };
  }

  return { status: 'signed-in', userId: user.id.toLowerCase() };
}
