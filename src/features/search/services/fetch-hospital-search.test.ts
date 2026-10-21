import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { searchConfig } from '@/shared/config/search';

import type { SearchMatch } from '../types/search-match';
import type { SearchResults } from '../types/search-results';
import { fetchHospitalSearch } from './fetch-hospital-search';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

const testMatch: SearchMatch = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  slug: 'cbc-demo',
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'CBC — Demo',
  fasting_required: null,
  cost_type: null,
  cost_amount: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00+00:00',
  score: 100,
};

const fetchMock = vi.fn<typeof fetch>();

function createResults(data: SearchMatch[] = [testMatch]): SearchResults {
  return {
    data,
    meta: {
      limit: searchConfig.resultLimit,
      has_more: false,
    },
  };
}

describe('fetchHospitalSearch', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('normalizes the query and preserves unknown demo information', async () => {
    fetchMock.mockResolvedValue(Response.json(createResults()));

    const result = await fetchHospitalSearch(hospitalId, '  ECG  ');

    expect(result).toEqual(createResults());
    expect(result.data[0]?.fasting_required).toBeNull();
    expect(result.data[0]?.cost_amount).toBeNull();
    expect(result.data[0]?.room_id).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/api/hospitals/${hospitalId}/search?q=ecg`);
  });

  it('encodes Bangla query text correctly', async () => {
    fetchMock.mockResolvedValue(Response.json(createResults([])));

    await fetchHospitalSearch(hospitalId, 'ইসিজি');

    const requestedPath = fetchMock.mock.calls[0]?.[0];

    expect(typeof requestedPath).toBe('string');

    const url = new URL(String(requestedPath), 'https://sebapath.example');

    expect(url.pathname).toBe(`/api/hospitals/${hospitalId}/search`);
    expect(url.searchParams.get('q')).toBe('ইসিজি');
  });

  it('accepts an empty result list', async () => {
    fetchMock.mockResolvedValue(Response.json(createResults([])));

    await expect(fetchHospitalSearch(hospitalId, 'unknown')).resolves.toEqual(createResults([]));
  });

  it('rejects results from another hospital', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        createResults([
          {
            ...testMatch,
            hospital_id: otherHospitalId,
          },
        ]),
      ),
    );

    await expect(fetchHospitalSearch(hospitalId, 'cbc')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects missing required test fields', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        data: [{ test_id: testMatch.test_id }],
        meta: {
          limit: searchConfig.resultLimit,
          has_more: false,
        },
      }),
    );

    await expect(fetchHospitalSearch(hospitalId, 'cbc')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects an unexpected result limit', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...createResults(),
        meta: {
          limit: searchConfig.resultLimit + 1,
          has_more: false,
        },
      }),
    );

    await expect(fetchHospitalSearch(hospitalId, 'cbc')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects more results than the configured maximum', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        createResults(
          Array.from({ length: searchConfig.resultLimit + 1 }, () => ({
            ...testMatch,
          })),
        ),
      ),
    );

    await expect(fetchHospitalSearch(hospitalId, 'cbc')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it.each(['', '   ', '---', 'a'.repeat(searchConfig.maxQueryLength + 1)])(
    'rejects invalid query %j before making a request',
    async (query) => {
      await expect(fetchHospitalSearch(hospitalId, query)).rejects.toBeInstanceOf(Error);

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('rejects an invalid hospital ID before making a request', async () => {
    await expect(fetchHospitalSearch('invalid', 'cbc')).rejects.toBeInstanceOf(Error);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('preserves HTTP failures for the interface to handle', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          error: {
            code: 'SEARCH_UNAVAILABLE',
          },
        },
        { status: 503 },
      ),
    );

    await expect(fetchHospitalSearch(hospitalId, 'cbc')).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      status: 503,
    });
  });

  it('does not send a request when already cancelled', async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(fetchHospitalSearch(hospitalId, 'cbc', controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
