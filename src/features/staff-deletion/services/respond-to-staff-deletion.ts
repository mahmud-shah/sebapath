import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';

import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

import type { StaffDeletionKind, StaffDeletionResult } from '../types/staff-deletion';
import { deleteStaffRecord } from './delete-staff-record';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createDeletionResponse(result: StaffDeletionResult): NextResponse {
  switch (result.status) {
    case 'deleted':
      return NextResponse.json({ data: { status: 'deleted' } });
    case 'in-use':
      return NextResponse.json({ data: { status: 'in-use', usage: result.usage } });
    case 'invalid':
      return errorResponse('INVALID_STAFF_DELETION', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('SUPER_ADMIN_REQUIRED', 403);
    case 'not-found':
      return errorResponse('STAFF_RECORD_NOT_FOUND', 404);
    case 'conflict':
      return errorResponse('STAFF_RECORD_CHANGED', 409);
    case 'unavailable':
      return errorResponse('STAFF_DELETION_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('STAFF_DELETION_OUTCOME_UNKNOWN', 503);
  }
}

export async function respondToStaffDeletion(
  request: NextRequest,
  kind: StaffDeletionKind,
): Promise<NextResponse> {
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

    return finish(errorResponse('STAFF_DELETION_UNAVAILABLE', 503));
  }

  let result: StaffDeletionResult;

  try {
    result = await deleteStaffRecord(
      {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value);
            pendingResponse.cookies.set(name, value, options);
          }
        },
      },
      kind,
      input,
    );
  } catch {
    result = { status: 'outcome-unknown' };
  }

  return finish(createDeletionResponse(result));
}
