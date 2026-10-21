import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { publicApiConfig } from '@/shared/config/public-api';
import { fetchPublicJson } from '@/shared/lib/http/fetch-public-json';

import type { SearchResults } from '../types/search-results';
import { searchQuerySchema } from '../utils/search-query.schema';
import { createSearchResultsSchema } from '../utils/search-results.schema';

export async function fetchHospitalSearch(
  hospitalId: string,
  query: string,
  signal?: AbortSignal,
): Promise<SearchResults> {
  const validatedHospitalId = hospitalIdSchema.parse(hospitalId);
  const validatedQuery = searchQuerySchema.parse({ q: query });

  const searchParams = new URLSearchParams({
    q: validatedQuery.q,
  });

  const path =
    `${publicApiConfig.hospitalsPath}/${encodeURIComponent(validatedHospitalId)}` +
    `/${publicApiConfig.searchSegment}?${searchParams.toString()}`;

  return fetchPublicJson(path, createSearchResultsSchema(validatedHospitalId), signal);
}
