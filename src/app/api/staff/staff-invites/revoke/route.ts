import { NextResponse, type NextRequest } from 'next/server';

import { revokeStaffInvite } from '@/features/staff-invites/services/revoke-staff-invite';
import type { StaffInviteRevokeResult } from '@/features/staff-invites/types/staff-invites';
import { staffInviteRevokeSchema } from '@/features/staff-invites/utils/staff-invite.schema';
import { staffInvitesConfig } from '@/shared/config/staff-invites';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createRevokeResponse(result: StaffInviteRevokeResult): NextResponse {
  switch (result.status) {
    case 'revoked':
      return NextResponse.json({ data: { revoked: true } });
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
    case 'invite-not-found':
      return errorResponse('STAFF_INVITE_NOT_FOUND', 404);
    case 'unavailable':
      return errorResponse('STAFF_INVITES_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('STAFF_INVITE_OUTCOME_UNKNOWN', 503);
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
    input = await readLimitedJson(request, staffInvitesConfig.maxBodyBytes);
  } catch (error: unknown) {
    if (error instanceof RequestBodyError) {
      return finish(errorResponse(error.code, error.status));
    }

    return finish(errorResponse('STAFF_INVITES_UNAVAILABLE', 503));
  }

  const parsed = staffInviteRevokeSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_STAFF_INVITE', 400));
  }

  let result: StaffInviteRevokeResult;

  try {
    result = await revokeStaffInvite(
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

  return finish(createRevokeResponse(result));
}
