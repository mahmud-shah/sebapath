import { publicApiConfig } from '@/shared/config/public-api';
import { fetchPublicJson } from '@/shared/lib/http/fetch-public-json';

import type { PublicHospital } from '../types/public-hospital';
import { hospitalListResponseSchema } from '../utils/hospital-list-response.schema';

export async function fetchPublicHospitals(signal?: AbortSignal): Promise<PublicHospital[]> {
  const response = await fetchPublicJson(
    publicApiConfig.hospitalsPath,
    hospitalListResponseSchema,
    signal,
  );

  return response.data;
}
