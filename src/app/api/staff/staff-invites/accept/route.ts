import { NextResponse, type NextRequest } from 'next/server';

import { acceptStaffInvite } from '@/features/staff-invites/services/accept-staff-invite';
import type { StaffInviteAcceptResult } from '@/features/staff-invites/types/staff-invites';
import { staffInviteAcceptSchema } from '@/features/staff-invites/utils/staff-invite.schema';
import { staffInvitesConfig } from '@/shared/config/staff-invites';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createAcceptResponse(result: StaffInviteAcceptResult): NextResponse {
  switch (result.status) {
    case 'accepted':
      return NextResponse.json({ data: { accepted: true } });
    case 'invalid':
      return errorResponse('INVALID_STAFF_INVITE', 400);
    case 'invite-unavailable':
      return errorResponse('STAFF_INVITE_UNAVAILABLE', 410);
    case 'account-exists':
      return errorResponse('STAFF_ACCOUNT_EXISTS', 409);
    case 'weak-password':
      return errorResponse('WEAK_PASSWORD', 422);
    case 'unavailable':
      return errorResponse('STAFF_INVITES_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('STAFF_INVITE_OUTCOME_UNKNOWN', 503);
  }
}

function finish(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
  response.headers.set('Expires', '0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('Vary', 'Origin, Sec-Fetch-Site');
  response.headers.set('X-Content-Type-Options', 'nosniff');

  return response;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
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

  const parsed = staffInviteAcceptSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_STAFF_INVITE', 400));
  }

  let result: StaffInviteAcceptResult;

  try {
    result = await acceptStaffInvite(parsed.data);
  } catch {
    result = { status: 'outcome-unknown' };
  }

  return finish(createAcceptResponse(result));
}
