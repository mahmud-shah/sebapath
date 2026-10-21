import { listPublicHospitals } from '@/features/hospitals/services/list-public-hospitals';
import { apiConfig } from '@/shared/config/api';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    const hospitals = await listPublicHospitals();

    return Response.json(
      { data: hospitals },
      {
        status: 200,
        headers: apiConfig.responseHeaders,
      },
    );
  } catch {
    return Response.json(
      {
        error: {
          code: 'HOSPITALS_UNAVAILABLE',
        },
      },
      {
        status: 503,
        headers: apiConfig.responseHeaders,
      },
    );
  }
}
