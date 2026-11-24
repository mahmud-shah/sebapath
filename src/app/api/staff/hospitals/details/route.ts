import { NextResponse, type NextRequest } from 'next/server';

import { loadStaffHospital } from '@/features/staff-hospitals/services/load-staff-hospital';
import type { StaffHospitalRecordResult } from '@/features/staff-hospitals/types/staff-hospital-record';
import { staffHospitalRecordQuerySchema } from '@/features/staff-hospitals/utils/staff-hospital-record.schema';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createDetailsResponse(result: StaffHospitalRecordResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_HOSPITAL_ID', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('HOSPITAL_ACCESS_REQUIRED', 403);
    case 'hospital-not-found':
      return errorResponse('HOSPITAL_NOT_FOUND', 404);
    case 'unavailable':
      return errorResponse('STAFF_HOSPITAL_UNAVAILABLE', 503);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();

  function finish(response: NextResponse): NextResponse {
    for (const cookie of pendingResponse.cookies.getAll()) {
      response.cookies.set(cookie);
    }

    response.headers.set(
      'Cache-Control',
      'private, no-cache, no-store, must-revalidate, max-age=0',
    );
    response.headers.set('Expires', '0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Vary', 'Cookie');
    response.headers.set('X-Content-Type-Options', 'nosniff');

    return response;
  }

  const entries = [...request.nextUrl.searchParams.entries()];

  if (entries.length !== 1 || entries[0]?.[0] !== 'hospitalId') {
    return finish(errorResponse('INVALID_HOSPITAL_ID', 400));
  }

  const query = staffHospitalRecordQuerySchema.safeParse({
    hospitalId: entries[0][1],
  });

  if (!query.success) {
    return finish(errorResponse('INVALID_HOSPITAL_ID', 400));
  }

  let result: StaffHospitalRecordResult;

  try {
    result = await loadStaffHospital(
      {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value);
            pendingResponse.cookies.set(name, value, options);
          }
        },
      },
      query.data,
    );
  } catch {
    result = { status: 'unavailable' };
  }

  return finish(createDetailsResponse(result));
}
