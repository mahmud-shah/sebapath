import { NextResponse, type NextRequest } from 'next/server';

import { loadStaffAccess } from '@/features/staff-auth/services/load-staff-access';
import type { StaffAccessResult } from '@/features/staff-auth/types/staff-access-result';

export const dynamic = 'force-dynamic';

function createAccessResponse(result: StaffAccessResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.access });

    case 'signed-out':
      return NextResponse.json({ error: { code: 'AUTHENTICATION_REQUIRED' } }, { status: 401 });

    case 'mfa-required':
      return NextResponse.json({ error: { code: 'MFA_REQUIRED' } }, { status: 403 });

    case 'account-unavailable':
      return NextResponse.json({ error: { code: 'STAFF_ACCOUNT_UNAVAILABLE' } }, { status: 403 });

    case 'unavailable':
      return NextResponse.json({ error: { code: 'STAFF_ACCESS_UNAVAILABLE' } }, { status: 503 });
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();
  let result: StaffAccessResult;

  try {
    result = await loadStaffAccess({
      getAll: () => request.cookies.getAll(),

      setAll: (cookies, headers) => {
        for (const { name, value, options } of cookies) {
          request.cookies.set(name, value);
          pendingResponse.cookies.set(name, value, options);
        }

        for (const [name, value] of Object.entries(headers)) {
          pendingResponse.headers.set(name, value);
        }
      },
    });
  } catch {
    result = { status: 'unavailable' };
  }

  const response = createAccessResponse(result);

  for (const cookie of pendingResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  for (const name of ['Cache-Control', 'Expires', 'Pragma']) {
    const value = pendingResponse.headers.get(name);

    if (value !== null) {
      response.headers.set(name, value);
    }
  }

  response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
  response.headers.set('Expires', '0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Vary', 'Cookie');
  response.headers.set('X-Content-Type-Options', 'nosniff');

  return response;
}
