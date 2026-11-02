import { NextResponse, type NextRequest } from 'next/server';

import { loadStaffHospitals } from '@/features/staff-hospitals/services/load-staff-hospitals';
import type { StaffHospitalsResult } from '@/features/staff-hospitals/types/staff-hospitals-result';

export const dynamic = 'force-dynamic';

function createHospitalsResponse(result: StaffHospitalsResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.data });

    case 'signed-out':
      return NextResponse.json({ error: { code: 'AUTHENTICATION_REQUIRED' } }, { status: 401 });

    case 'mfa-required':
      return NextResponse.json({ error: { code: 'MFA_REQUIRED' } }, { status: 403 });

    case 'account-unavailable':
      return NextResponse.json({ error: { code: 'STAFF_ACCOUNT_UNAVAILABLE' } }, { status: 403 });

    case 'forbidden':
      return NextResponse.json({ error: { code: 'STAFF_ACCESS_REQUIRED' } }, { status: 403 });

    case 'unavailable':
      return NextResponse.json({ error: { code: 'STAFF_HOSPITALS_UNAVAILABLE' } }, { status: 503 });
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();
  let result: StaffHospitalsResult;

  try {
    result = await loadStaffHospitals({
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

  const response = createHospitalsResponse(result);

  for (const cookie of pendingResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
  response.headers.set('Expires', '0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Vary', 'Cookie');
  response.headers.set('X-Content-Type-Options', 'nosniff');

  return response;
}
