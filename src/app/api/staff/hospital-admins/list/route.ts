import { NextResponse, type NextRequest } from 'next/server';

import { loadHospitalAdmins } from '@/features/staff-admin/services/load-hospital-admins';
import type { HospitalAdminsResult } from '@/features/staff-admin/types/hospital-admin-directory';
import { hospitalAdminsQuerySchema } from '@/features/staff-admin/utils/hospital-admin-directory.schema';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createListResponse(result: HospitalAdminsResult): NextResponse {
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
      return errorResponse('SUPER_ADMIN_REQUIRED', 403);
    case 'hospital-not-found':
      return errorResponse('HOSPITAL_NOT_FOUND', 404);
    case 'unavailable':
      return errorResponse('HOSPITAL_ADMINS_UNAVAILABLE', 503);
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

  const query = hospitalAdminsQuerySchema.safeParse({
    hospitalId: entries[0][1],
  });

  if (!query.success) {
    return finish(errorResponse('INVALID_HOSPITAL_ID', 400));
  }

  let result: HospitalAdminsResult;

  try {
    result = await loadHospitalAdmins(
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

  return finish(createListResponse(result));
}
