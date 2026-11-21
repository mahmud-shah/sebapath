import { NextResponse, type NextRequest } from 'next/server';

import { changeSuperAdmin } from '@/features/staff-admin/services/change-super-admin';
import type { SuperAdminChangeResult } from '@/features/staff-admin/types/super-admin-change-result';
import { superAdminChangeSchema } from '@/features/staff-admin/utils/super-admin-change.schema';
import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';
import { loadSuperAdminMembership } from '@/features/staff-admin/services/load-super-admin-membership';
import type { SuperAdminMembershipResult } from '@/features/staff-admin/types/super-admin-membership-result';
import { superAdminMembershipQuerySchema } from '@/features/staff-admin/utils/super-admin-membership.schema';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createChangeResponse(result: SuperAdminChangeResult): NextResponse {
  switch (result.status) {
    case 'saved':
      return NextResponse.json({ data: { revision: result.revision } });

    case 'invalid':
      return errorResponse('INVALID_ROLE_CHANGE', 400);

    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);

    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);

    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);

    case 'forbidden':
      return errorResponse('SUPER_ADMIN_REQUIRED', 403);

    case 'conflict':
      return errorResponse('ROLE_CHANGE_CONFLICT', 409);

    case 'last-super-admin':
      return errorResponse('LAST_SUPER_ADMIN', 409);

    case 'membership-not-found':
      return errorResponse('SUPER_ADMIN_NOT_FOUND', 404);

    case 'user-not-found':
      return errorResponse('AUTH_USER_NOT_FOUND', 404);

    case 'unavailable':
      return errorResponse('ROLE_CHANGE_UNAVAILABLE', 503);

    case 'outcome-unknown':
      return errorResponse('ROLE_CHANGE_OUTCOME_UNKNOWN', 503);
  }
}

function finalizeResponse(response: NextResponse, pendingResponse: NextResponse): NextResponse {
  for (const cookie of pendingResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
  response.headers.set('Expires', '0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Vary', 'Cookie, Origin, Sec-Fetch-Site');
  response.headers.set('X-Content-Type-Options', 'nosniff');

  return response;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();
  const finish = (response: NextResponse) => finalizeResponse(response, pendingResponse);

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

    return finish(errorResponse('ROLE_CHANGE_UNAVAILABLE', 503));
  }

  const parsed = superAdminChangeSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_ROLE_CHANGE', 400));
  }

  let result: SuperAdminChangeResult;

  try {
    result = await changeSuperAdmin(
      {
        getAll: () => request.cookies.getAll(),

        setAll: (cookies, headers) => {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value);
            pendingResponse.cookies.set(name, value, options);
          }

          for (const name of ['Cache-Control', 'Expires', 'Pragma']) {
            const value = headers[name];

            if (value !== undefined) {
              pendingResponse.headers.set(name, value);
            }
          }
        },
      },
      parsed.data,
    );
  } catch {
    result = { status: 'outcome-unknown' };
  }

  return finish(createChangeResponse(result));
}
function createMembershipResponse(result: SuperAdminMembershipResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.data });

    case 'invalid':
      return errorResponse('INVALID_MEMBERSHIP_QUERY', 400);

    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);

    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);

    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);

    case 'forbidden':
      return errorResponse('SUPER_ADMIN_REQUIRED', 403);

    case 'unavailable':
      return errorResponse('MEMBERSHIP_LOOKUP_UNAVAILABLE', 503);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();
  const finish = (response: NextResponse) => finalizeResponse(response, pendingResponse);

  const searchParams = request.nextUrl.searchParams;
  const queryValues = Object.fromEntries(
    [...new Set(searchParams.keys())].map((key) => {
      const values = searchParams.getAll(key);

      return [key, values.length === 1 ? values[0] : values];
    }),
  );

  const query = superAdminMembershipQuerySchema.safeParse(queryValues);

  if (!query.success) {
    return finish(errorResponse('INVALID_MEMBERSHIP_QUERY', 400));
  }

  let result: SuperAdminMembershipResult;

  try {
    result = await loadSuperAdminMembership(
      {
        getAll: () => request.cookies.getAll(),

        setAll: (cookies, headers) => {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value);
            pendingResponse.cookies.set(name, value, options);
          }

          for (const name of ['Cache-Control', 'Expires', 'Pragma']) {
            const value = headers[name];

            if (value !== undefined) {
              pendingResponse.headers.set(name, value);
            }
          }
        },
      },
      query.data,
    );
  } catch {
    result = { status: 'unavailable' };
  }

  return finish(createMembershipResponse(result));
}
