import { NextResponse, type NextRequest } from 'next/server';

import { loadStaffReports } from '@/features/staff-reports/services/load-staff-reports';
import { saveStaffReportStatus } from '@/features/staff-reports/services/save-staff-report-status';
import type {
  StaffReportChangeResult,
  StaffReportsResult,
} from '@/features/staff-reports/types/staff-reports';
import {
  staffReportChangeSchema,
  staffReportsQuerySchema,
} from '@/features/staff-reports/utils/staff-report.schema';
import { staffApiConfig } from '@/shared/config/staff-api';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export const dynamic = 'force-dynamic';

const queryKeys: ReadonlySet<string> = new Set([
  'hospitalId',
  'status',
  'beforeCreatedAt',
  'beforeReportId',
]);

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code } }, { status });
}

function createListResponse(result: StaffReportsResult): NextResponse {
  switch (result.status) {
    case 'resolved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_REPORT_QUERY', 400);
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
      return errorResponse('STAFF_REPORTS_UNAVAILABLE', 503);
  }
}

function createChangeResponse(result: StaffReportChangeResult): NextResponse {
  switch (result.status) {
    case 'saved':
      return NextResponse.json({ data: result.data });
    case 'invalid':
      return errorResponse('INVALID_REPORT_CHANGE', 400);
    case 'signed-out':
      return errorResponse('AUTHENTICATION_REQUIRED', 401);
    case 'mfa-required':
      return errorResponse('MFA_REQUIRED', 403);
    case 'account-unavailable':
      return errorResponse('STAFF_ACCOUNT_UNAVAILABLE', 403);
    case 'forbidden':
      return errorResponse('HOSPITAL_ACCESS_REQUIRED', 403);
    case 'conflict':
      return errorResponse('REPORT_CHANGE_CONFLICT', 409);
    case 'report-not-found':
      return errorResponse('REPORT_NOT_FOUND', 404);
    case 'revision-limit':
      return errorResponse('REPORT_REVISION_LIMIT', 422);
    case 'unavailable':
      return errorResponse('REPORT_CHANGE_UNAVAILABLE', 503);
    case 'outcome-unknown':
      return errorResponse('REPORT_CHANGE_OUTCOME_UNKNOWN', 503);
  }
}

function readQuery(params: URLSearchParams): unknown {
  const values = new Map<string, string>();

  for (const [key, value] of params.entries()) {
    if (!queryKeys.has(key) || values.has(key)) {
      return null;
    }

    values.set(key, value);
  }

  const createdAt = values.get('beforeCreatedAt');
  const reportId = values.get('beforeReportId');

  if ((createdAt === undefined) !== (reportId === undefined)) {
    return null;
  }

  return {
    hospitalId: values.get('hospitalId'),
    status: values.get('status'),
    before: createdAt === undefined ? null : { createdAt, reportId },
  };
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

  const query = staffReportsQuerySchema.safeParse(readQuery(request.nextUrl.searchParams));

  if (!query.success) {
    return finish(errorResponse('INVALID_REPORT_QUERY', 400));
  }

  let result: StaffReportsResult;

  try {
    result = await loadStaffReports(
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
    return finish(errorResponse('REPORT_CHANGE_UNAVAILABLE', 503));
  }

  const parsed = staffReportChangeSchema.safeParse(input);

  if (!parsed.success) {
    return finish(errorResponse('INVALID_REPORT_CHANGE', 400));
  }

  let result: StaffReportChangeResult;

  try {
    result = await saveStaffReportStatus(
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

  return finish(createChangeResponse(result));
}
