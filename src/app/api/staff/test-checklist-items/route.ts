import { NextResponse, type NextRequest } from 'next/server';

import { loadStaffTestChecklistItems } from '@/features/staff-tests/services/load-staff-test-checklist-items';
import { saveStaffTestChecklistItems } from '@/features/staff-tests/services/save-staff-test-checklist-items';
import type {
  StaffTestChecklistItemsResult,
  StaffTestChecklistItemsSaveResult,
} from '@/features/staff-tests/types/staff-test-checklist-items';
import {
  staffTestChecklistItemsChangeSchema,
  staffTestChecklistItemsQuerySchema,
} from '@/features/staff-tests/utils/staff-test-checklist-items.schema';
import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createSaveResponse(result: StaffTestChecklistItemsSaveResult): NextResponse {
  switch (result.status) {
    case 'saved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_TEST_CHECKLIST_ITEMS_CHANGE', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('HOSPITAL_ACCESS_REQUIRED', 403);
    case 'conflict':
      return errorResponse('TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT', 409);
    case 'hospital-not-found':
      return errorResponse('HOSPITAL_NOT_FOUND', 404);
    case 'test-not-found':
      return errorResponse('TEST_NOT_FOUND', 404);
    case 'checklist-item-not-found':
      return errorResponse('CHECKLIST_ITEM_NOT_FOUND', 404);
    case 'unavailable':
      return errorResponse('TEST_CHECKLIST_ITEMS_SAVE_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('TEST_CHECKLIST_ITEMS_SAVE_OUTCOME_UNKNOWN', 503);
  }
}

function createListingResponse(result: StaffTestChecklistItemsResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_TEST_CHECKLIST_ITEMS_QUERY', 400);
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
    case 'test-not-found':
      return errorResponse('TEST_NOT_FOUND', 404);
    case 'unavailable':
      return errorResponse('STAFF_TEST_CHECKLIST_ITEMS_UNAVAILABLE', 503);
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

  const params = request.nextUrl.searchParams;
  const keys = [...params.keys()];

  if (
    keys.length !== 2 ||
    params.getAll('hospitalId').length !== 1 ||
    params.getAll('testId').length !== 1
  ) {
    return finish(errorResponse('INVALID_TEST_CHECKLIST_ITEMS_QUERY', 400));
  }

  const query = staffTestChecklistItemsQuerySchema.safeParse({
    hospitalId: params.get('hospitalId'),
    testId: params.get('testId'),
  });

  if (!query.success) {
    return finish(errorResponse('INVALID_TEST_CHECKLIST_ITEMS_QUERY', 400));
  }

  let result: StaffTestChecklistItemsResult;

  try {
    result = await loadStaffTestChecklistItems(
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
    input = await readLimitedJson(request, staffApiConfig.testChecklistItemMutationMaxBodyBytes);
  } catch (error: unknown) {
    if (error instanceof RequestBodyError) {
      return finish(errorResponse(error.code, error.status));
    }

    return finish(errorResponse('TEST_CHECKLIST_ITEMS_SAVE_UNAVAILABLE', 503));
  }

  const parsed = staffTestChecklistItemsChangeSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_TEST_CHECKLIST_ITEMS_CHANGE', 400));
  }

  let result: StaffTestChecklistItemsSaveResult;

  try {
    result = await saveStaffTestChecklistItems(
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
