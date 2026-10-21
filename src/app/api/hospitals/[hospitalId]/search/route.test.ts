import { beforeEach, describe, expect, it, vi } from 'vitest';

import { publicHospitalExists } from '@/features/hospitals/services/public-hospital-exists';
import { searchHospitalTests } from '@/features/search/services/search-hospital-tests';

import type { SearchMatch } from '@/features/search/types/search-match';

import { GET } from './route';

vi.mock('@/features/hospitals/services/public-hospital-exists', () => ({
  publicHospitalExists: vi.fn(),
}));

vi.mock('@/features/search/services/search-hospital-tests', () => ({
  searchHospitalTests: vi.fn(),
}));

const publicHospitalExistsMock = vi.mocked(publicHospitalExists);
const searchHospitalTestsMock = vi.mocked(searchHospitalTests);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const endpoint = `http://localhost/api/hospitals/${hospitalId}/search`;

const context = {
  params: Promise.resolve({ hospitalId }),
};

const match: SearchMatch = {
  test_id: '40000000-0000-4000-8000-000000000003',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000003',
  room_id: '30000000-0000-4000-8000-000000000003',
  slug: 'chest-xray',
  name_bn: 'বুকের এক্স-রে — ডেমো',
  name_en: 'Chest X-ray — Demo',
  fasting_required: null,
  cost_type: null,
  cost_amount: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00.000Z',
  score: 100,
};

describe('GET /api/hospitals/[hospitalId]/search', () => {
  beforeEach(() => {
    publicHospitalExistsMock.mockReset();
    searchHospitalTestsMock.mockReset();

    publicHospitalExistsMock.mockResolvedValue(true);
    searchHospitalTestsMock.mockResolvedValue({
      data: [],
      meta: { limit: 20, has_more: false },
    });
  });

  it('passes a normalized query and returns matching summaries', async () => {
    const result: Awaited<ReturnType<typeof searchHospitalTests>> = {
      data: [match],
      meta: { limit: 20, has_more: false },
    };

    searchHospitalTestsMock.mockResolvedValue(result);

    const response = await GET(new Request(`${endpoint}?q=%20X-RAY%20`), context);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(result);
    expect(searchHospitalTestsMock).toHaveBeenCalledWith(hospitalId, 'x ray');
  });

  it('returns an empty result when no tests match', async () => {
    const response = await GET(new Request(`${endpoint}?q=zzzzzz`), context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [],
      meta: { limit: 20, has_more: false },
    });
  });

  it('rejects an invalid hospital ID before database access', async () => {
    const response = await GET(new Request(`${endpoint}?q=ecg`), {
      params: Promise.resolve({ hospitalId: 'invalid' }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_HOSPITAL_ID' },
    });

    expect(publicHospitalExistsMock).not.toHaveBeenCalled();
    expect(searchHospitalTestsMock).not.toHaveBeenCalled();
  });

  it.each(['', '?q=---', '?q=ecg&unknown=value', '?q=ecg&q=cbc'])(
    'rejects invalid search parameters: %s',
    async (suffix) => {
      const response = await GET(new Request(`${endpoint}${suffix}`), context);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_SEARCH_QUERY' },
      });

      expect(publicHospitalExistsMock).not.toHaveBeenCalled();
      expect(searchHospitalTestsMock).not.toHaveBeenCalled();
    },
  );

  it('returns 404 for an unavailable hospital', async () => {
    publicHospitalExistsMock.mockResolvedValue(false);

    const response = await GET(new Request(`${endpoint}?q=ecg`), context);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'HOSPITAL_NOT_FOUND' },
    });

    expect(searchHospitalTestsMock).not.toHaveBeenCalled();
  });

  it.each(['hospital', 'search'] as const)(
    'handles a failed %s lookup without exposing internal details',
    async (source) => {
      const failure = new Error('Private database failure');

      if (source === 'hospital') {
        publicHospitalExistsMock.mockRejectedValue(failure);
      } else {
        searchHospitalTestsMock.mockRejectedValue(failure);
      }

      const response = await GET(new Request(`${endpoint}?q=ecg`), context);

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: { code: 'SEARCH_UNAVAILABLE' },
      });
    },
  );
});
