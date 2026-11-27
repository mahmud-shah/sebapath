import { NextResponse, type NextRequest } from 'next/server';

import { findStaffUser } from '@/features/staff-admin/services/find-staff-user';
import type { StaffUserLookupResult } from '@/features/staff-admin/types/hospital-admin-directory';
import { staffUserLookupSchema } from '@/features/staff-admin/utils/hospital-admin-directory.schema';
import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createLookupResponse(result: StaffUserLookupResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_EMAIL', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('SUPER_ADMIN_REQUIRED', 403);
    case 'ambiguous':
      return errorResponse('STAFF_EMAIL_AMBIGUOUS', 409);
    case 'unavailable':
      return errorResponse('STAFF_USER_LOOKUP_UNAVAILABLE', 503);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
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
    response.headers.set('Vary', 'Cookie, Origin, Sec-Fetch-Site');
    response.headers.set('X-Content-Type-Options', 'nosniff');

    return response;
  }

  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');

  if (origin !== request.nextUrl.origin || (fetchSite !== null && fetchSite !== 'same-origin')) {
    return finish(errorResponse('INVALID_REQUEST_ORIGIN', 403));
  }

  let input: unknown;

  try {
    input = await readLimitedJson(request, staffApiConfig.mutationMaxBodyBytes);
  } catch (error: unknown) {
    if (error instanceof RequestBodyError) {
      return finish(errorResponse(error.code, error.status));
    }

    return finish(errorResponse('STAFF_USER_LOOKUP_UNAVAILABLE', 503));
  }

  const parsed = staffUserLookupSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_EMAIL', 400));
  }

  let result: StaffUserLookupResult;

  try {
    result = await findStaffUser(
      {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value);
            pendingResponse.cookies.set(name, value, options);
          }
        },
      },
      parsed.data,
    );
  } catch {
    result = { status: 'unavailable' };
  }

  return finish(createLookupResponse(result));
}
