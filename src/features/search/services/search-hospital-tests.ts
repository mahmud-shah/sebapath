import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { searchConfig } from '@/shared/config/search';

import { buildSearchIndexQuery } from './build-search-index-query';
import { rankSearchRecords } from '../utils/rank-search-records';

import type { SearchIndexRecord } from '../types/search-index-record';

export async function searchHospitalTests(hospitalId: string, query: string) {
  const signal = AbortSignal.timeout(apiConfig.databaseTimeoutMs);
  const records: SearchIndexRecord[] = [];

  for (
    let offset = 0;
    offset <= searchConfig.maxIndexedTests;
    offset += searchConfig.indexPageSize
  ) {
    const { data, error } = await buildSearchIndexQuery(hospitalId, offset, signal);

    if (error || data === null) {
      throw new Error('SEARCH_UNAVAILABLE');
    }

    records.push(...data);

    if (records.length > searchConfig.maxIndexedTests) {
      throw new Error('SEARCH_CAPACITY_EXCEEDED');
    }

    if (data.length < searchConfig.indexPageSize) {
      break;
    }
  }

  const matches = rankSearchRecords(records, query);

  return {
    data: matches.slice(0, searchConfig.resultLimit),
    meta: {
      limit: searchConfig.resultLimit,
      has_more: matches.length > searchConfig.resultLimit,
    },
  };
}
