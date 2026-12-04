import { NextResponse, type NextRequest } from 'next/server';

import { createStaffInvite } from '@/features/staff-invites/services/create-staff-invite';
import { loadStaffInvites } from '@/features/staff-invites/services/load-staff-invites';
import type {
  StaffInviteCreateResult,
  StaffInvitesResult,
} from '@/features/staff-invites/types/staff-invites';
import {
  staffInviteCreateSchema,
  staffInvitesQuerySchema,
} from '@/features/staff-invites/utils/staff-invite.schema';
import { staffInvitesConfig } from '@/shared/config/staff-invites';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

type Cookies = Parameters<typeof loadStaffInvites>[0];

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createListResponse(result: StaffInvitesResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: { invites: result.data } });
    case 'invalid':
      return errorResponse('INVALID_STAFF_INVITE_QUERY', 400);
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
      return errorResponse('STAFF_INVITES_UNAVAILABLE', 503);
  }
}

function createCreateResponse(result: StaffInviteCreateResult, origin: string): NextResponse {
  switch (result.status) {
    case 'created':
      return NextResponse.json({
        data: {
          inviteId: result.data.inviteId,
          email: result.data.email,
          expiresAt: result.data.expiresAt,
          inviteUrl: new URL(`${staffInvitesConfig.pagePath}#${result.data.token}`, origin).href,
        },
      });
    case 'invalid':
      return errorResponse('INVALID_STAFF_INVITE', 400);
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
    case 'account-exists':
      return errorResponse('STAFF_ACCOUNT_EXISTS', 409);
    case 'conflict':
      return errorResponse('STAFF_INVITE_CONFLICT', 409);
    case 'unavailable':
      return errorResponse('STAFF_INVITES_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('STAFF_INVITE_OUTCOME_UNKNOWN', 503);
  }
}

function cookieAccess(request: NextRequest, pendingResponse: NextResponse): Cookies {
  return {
    getAll: () => request.cookies.getAll(),
    setAll: (cookies) => {
      for (const { name, value, options } of cookies) {
        request.cookies.set(name, value);
        pendingResponse.cookies.set(name, value, options);
      }
    },
  };
}

function finalize(response: NextResponse, pendingResponse: NextResponse, vary: string) {
  for (const cookie of pendingResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
  response.headers.set('Expires', '0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Vary', vary);
  response.headers.set('X-Content-Type-Options', 'nosniff');

  return response;
}

function readQuery(params: URLSearchParams): unknown {
  const keys = [...params.keys()];

  if (keys.length !== 1 || keys[0] !== 'hospitalId') {
    return null;
  }

  return { hospitalId: params.get('hospitalId') };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();
  const finish = (response: NextResponse) => finalize(response, pendingResponse, 'Cookie');

  const query = staffInvitesQuerySchema.safeParse(readQuery(request.nextUrl.searchParams));

  if (!query.success) {
    return finish(errorResponse('INVALID_STAFF_INVITE_QUERY', 400));
  }

  let result: StaffInvitesResult;

  try {
    result = await loadStaffInvites(cookieAccess(request, pendingResponse), query.data);
  } catch {
    result = { status: 'unavailable' };
  }

  return finish(createListResponse(result));
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const pendingResponse = new NextResponse();
  const finish = (response: NextResponse) =>
    finalize(response, pendingResponse, 'Cookie, Origin, Sec-Fetch-Site');

  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');

  if (origin !== request.nextUrl.origin || (fetchSite !== null && fetchSite !== 'same-origin')) {
    return finish(errorResponse('INVALID_REQUEST_ORIGIN', 403));
  }

  let input: unknown;

  try {
    input = await readLimitedJson(request, staffInvitesConfig.maxBodyBytes);
  } catch (error: unknown) {
    if (error instanceof RequestBodyError) {
      return finish(errorResponse(error.code, error.status));
    }

    return finish(errorResponse('STAFF_INVITES_UNAVAILABLE', 503));
  }

  const parsed = staffInviteCreateSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_STAFF_INVITE', 400));
  }

  let result: StaffInviteCreateResult;

  try {
    result = await createStaffInvite(cookieAccess(request, pendingResponse), parsed.data);
  } catch {
    result = { status: 'outcome-unknown' };
  }

  return finish(createCreateResponse(result, request.nextUrl.origin));
}
