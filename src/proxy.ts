import type { NextRequest } from 'next/server';

import { refreshStaffSession } from '@/shared/lib/supabase/refresh-staff-session';

export function proxy(request: NextRequest) {
  return refreshStaffSession(request);
}

export const config = {
  matcher: ['/staff/:path*', '/api/staff/:path*'],
};
