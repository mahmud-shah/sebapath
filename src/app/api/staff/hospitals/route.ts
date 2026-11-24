import { NextResponse, type NextRequest } from 'next/server';

import { loadStaffHospitals } from '@/features/staff-hospitals/services/load-staff-hospitals';
import { saveStaffHospital } from '@/features/staff-hospitals/services/save-staff-hospital';
import type { StaffHospitalSaveResult } from '@/features/staff-hospitals/types/staff-hospital-record';
import type { StaffHospitalsResult } from '@/features/staff-hospitals/types/staff-hospitals-result';
import { staffHospitalChangeSchema } from '@/features/staff-hospitals/utils/staff-hospital-record.schema';
import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createSaveResponse(result: StaffHospitalSaveResult): NextResponse {
  switch (result.status) {
    case 'saved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_HOSPITAL_CHANGE', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('SUPER_ADMIN_REQUIRED', 403);
    case 'conflict':
      return errorResponse('HOSPITAL_CHANGE_CONFLICT', 409);
    case 'slug-conflict':
      return errorResponse('HOSPITAL_SLUG_CONFLICT', 409);
    case 'hospital-not-found':
      return errorResponse('HOSPITAL_NOT_FOUND', 404);
    case 'revision-limit':
      return errorResponse('HOSPITAL_REVISION_LIMIT', 422);
    case 'unavailable':
      return errorResponse('HOSPITAL_SAVE_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('HOSPITAL_SAVE_OUTCOME_UNKNOWN', 503);
  }
}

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
    input = await readLimitedJson(request, staffApiConfig.hospitalMutationMaxBodyBytes);
  } catch (error: unknown) {
    if (error instanceof RequestBodyError) {
      return finish(errorResponse(error.code, error.status));
    }

    return finish(errorResponse('HOSPITAL_SAVE_UNAVAILABLE', 503));
  }

  const parsed = staffHospitalChangeSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_HOSPITAL_CHANGE', 400));
  }

  let result: StaffHospitalSaveResult;

  try {
    result = await saveStaffHospital(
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
    result = { status: 'outcome-unknown' };
  }

  return finish(createSaveResponse(result));
}
