import { publicHospitalExists } from '@/features/hospitals/services/public-hospital-exists';
import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { searchHospitalTests } from '@/features/search/services/search-hospital-tests';
import { searchQuerySchema } from '@/features/search/utils/search-query.schema';
import { apiConfig } from '@/shared/config/api';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: RouteContext<'/api/hospitals/[hospitalId]/search'>,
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

    const searchParams = new URL(request.url).searchParams;
    const queryValues: Record<string, string | string[]> = {};

    for (const key of searchParams.keys()) {
      const values = searchParams.getAll(key);
      queryValues[key] = values.length === 1 ? (values[0] ?? '') : values;
    }

    const query = searchQuerySchema.safeParse(queryValues);

    if (!query.success) {
      return Response.json(
        { error: { code: 'INVALID_SEARCH_QUERY' } },
        { status: 400, headers: apiConfig.responseHeaders },
      );
    }

    const hospitalExists = await publicHospitalExists(hospitalId.data);

    if (!hospitalExists) {
      return Response.json(
        { error: { code: 'HOSPITAL_NOT_FOUND' } },
        { status: 404, headers: apiConfig.responseHeaders },
      );
    }

    const result = await searchHospitalTests(hospitalId.data, query.data.q);

    return Response.json(result, {
      status: 200,
      headers: apiConfig.responseHeaders,
    });
  } catch {
    return Response.json(
      { error: { code: 'SEARCH_UNAVAILABLE' } },
      { status: 503, headers: apiConfig.responseHeaders },
    );
  }
}
