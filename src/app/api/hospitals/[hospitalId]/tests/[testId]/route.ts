import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { getPublicTestDetail } from '@/features/tests/services/get-public-test-detail';
import { testIdSchema } from '@/features/tests/utils/test-id.schema';
import { apiConfig } from '@/shared/config/api';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: RouteContext<'/api/hospitals/[hospitalId]/tests/[testId]'>,
): Promise<Response> {
  try {
    const params = await context.params;
    const hospitalId = hospitalIdSchema.safeParse(params.hospitalId);

    if (!hospitalId.success) {
      return Response.json(
        { error: { code: 'INVALID_HOSPITAL_ID' } },
        { status: 400, headers: apiConfig.responseHeaders },
      );
    }

    const testId = testIdSchema.safeParse(params.testId);

    if (!testId.success) {
      return Response.json(
        { error: { code: 'INVALID_TEST_ID' } },
        { status: 400, headers: apiConfig.responseHeaders },
      );
    }

    const test = await getPublicTestDetail(hospitalId.data, testId.data);

    if (test === null) {
      return Response.json(
        { error: { code: 'TEST_NOT_FOUND' } },
        { status: 404, headers: apiConfig.responseHeaders },
      );
    }

    return Response.json({ data: test }, { status: 200, headers: apiConfig.responseHeaders });
  } catch {
    return Response.json(
      { error: { code: 'TEST_DETAIL_UNAVAILABLE' } },
      { status: 503, headers: apiConfig.responseHeaders },
    );
  }
}
