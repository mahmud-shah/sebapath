import { NextResponse, type NextRequest } from 'next/server';

import { saveStaffDepartment } from '@/features/staff-departments/services/save-staff-department';
import type { StaffDepartmentSaveResult } from '@/features/staff-departments/types/staff-department-save-result';
import { staffDepartmentChangeSchema } from '@/features/staff-departments/utils/staff-department.schema';
import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';
import { loadStaffDepartments } from '@/features/staff-departments/services/load-staff-departments';
import type { StaffDepartmentsResult } from '@/features/staff-departments/types/staff-departments-result';
import { staffDepartmentsQuerySchema } from '@/features/staff-departments/utils/staff-departments-response.schema';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createSaveResponse(result: StaffDepartmentSaveResult): NextResponse {
  switch (result.status) {
    case 'saved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_DEPARTMENT_CHANGE', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('HOSPITAL_ACCESS_REQUIRED', 403);
    case 'conflict':
      return errorResponse('DEPARTMENT_CHANGE_CONFLICT', 409);
    case 'slug-conflict':
      return errorResponse('DEPARTMENT_SLUG_CONFLICT', 409);
    case 'hospital-not-found':
      return errorResponse('HOSPITAL_NOT_FOUND', 404);
    case 'department-not-found':
      return errorResponse('DEPARTMENT_NOT_FOUND', 404);
    case 'revision-limit':
      return errorResponse('DEPARTMENT_REVISION_LIMIT', 422);
    case 'unavailable':
      return errorResponse('DEPARTMENT_SAVE_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('DEPARTMENT_SAVE_OUTCOME_UNKNOWN', 503);
  }
}

function createListingResponse(result: StaffDepartmentsResult): NextResponse {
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
      return errorResponse('STAFF_DEPARTMENTS_UNAVAILABLE', 503);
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

  const query = staffDepartmentsQuerySchema.safeParse({
    hospitalId: entries[0][1],
  });

  if (!query.success) {
    return finish(errorResponse('INVALID_HOSPITAL_ID', 400));
  }

  let result: StaffDepartmentsResult;

  try {
    result = await loadStaffDepartments(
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

  return finish(createListingResponse(result));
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
    return finish(errorResponse('DEPARTMENT_SAVE_UNAVAILABLE', 503));
  }

  const parsed = staffDepartmentChangeSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_DEPARTMENT_CHANGE', 400));
  }

  let result: StaffDepartmentSaveResult;

  try {
    result = await saveStaffDepartment(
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
