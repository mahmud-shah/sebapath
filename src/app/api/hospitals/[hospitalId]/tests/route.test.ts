import { beforeEach, describe, expect, it, vi } from 'vitest';

import { publicHospitalExists } from '@/features/hospitals/services/public-hospital-exists';
import { listPublicTests } from '@/features/tests/services/list-public-tests';

import type { PublicTestSummary } from '@/features/tests/types/public-test-summary';

import { GET } from './route';

vi.mock('@/features/hospitals/services/public-hospital-exists', () => ({
  publicHospitalExists: vi.fn(),
}));

vi.mock('@/features/tests/services/list-public-tests', () => ({
  listPublicTests: vi.fn(),
}));

const publicHospitalExistsMock = vi.mocked(publicHospitalExists);
const listPublicTestsMock = vi.mocked(listPublicTests);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const endpoint = `http://localhost/api/hospitals/${hospitalId}/tests`;

const context = {
  params: Promise.resolve({ hospitalId }),
};

const testSummary: PublicTestSummary = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: '30000000-0000-4000-8000-000000000001',
  slug: 'demo-cbc',
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'CBC — Demo',
  fasting_required: null,
  cost_type: null,
  cost_amount: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00.000Z',
};

describe('GET /api/hospitals/[hospitalId]/tests', () => {
  beforeEach(() => {
    publicHospitalExistsMock.mockReset();
    listPublicTestsMock.mockReset();

    publicHospitalExistsMock.mockResolvedValue(true);
    listPublicTestsMock.mockResolvedValue({
      data: [],
      pagination: {
        page: 1,
        page_size: 20,
        has_more: false,
      },
    });
  });

  it('passes pagination to the service and preserves unknown values', async () => {
    const result = {
      data: [testSummary],
      pagination: {
        page: 2,
        page_size: 2,
        has_more: true,
      },
    };

    listPublicTestsMock.mockResolvedValue(result);

    const response = await GET(new Request(`${endpoint}?page=2&pageSize=2`), context);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(result);
    expect(publicHospitalExistsMock).toHaveBeenCalledWith(hospitalId);
    expect(listPublicTestsMock).toHaveBeenCalledWith(hospitalId, 2, 2);
  });

  it('uses defaults and returns an empty list without inventing records', async () => {
    const response = await GET(new Request(endpoint), context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [],
      pagination: {
        page: 1,
        page_size: 20,
        has_more: false,
      },
    });

    expect(listPublicTestsMock).toHaveBeenCalledWith(hospitalId, 1, 20);
  });

  it('rejects an invalid hospital ID before database access', async () => {
    const response = await GET(new Request(endpoint), {
      params: Promise.resolve({ hospitalId: 'invalid' }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_HOSPITAL_ID' },
    });

    expect(publicHospitalExistsMock).not.toHaveBeenCalled();
    expect(listPublicTestsMock).not.toHaveBeenCalled();
  });

  it.each(['page=0', 'page=1.5', 'pageSize=51', 'unknown=value', 'page=1&page=2'])(
    'rejects invalid query parameters: %s',
    async (query) => {
      const response = await GET(new Request(`${endpoint}?${query}`), context);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_TEST_QUERY' },
      });

      expect(publicHospitalExistsMock).not.toHaveBeenCalled();
      expect(listPublicTestsMock).not.toHaveBeenCalled();
    },
  );

  it('returns 404 for an unavailable hospital', async () => {
    publicHospitalExistsMock.mockResolvedValue(false);

    const response = await GET(new Request(endpoint), context);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'HOSPITAL_NOT_FOUND' },
    });

    expect(listPublicTestsMock).not.toHaveBeenCalled();
  });

  it('handles a failed hospital lookup without exposing internal details', async () => {
    publicHospitalExistsMock.mockRejectedValue(new Error('Private hospital lookup failure'));

    const response = await GET(new Request(endpoint), context);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'TESTS_UNAVAILABLE' },
    });

    expect(listPublicTestsMock).not.toHaveBeenCalled();
  });

  it('handles a failed test lookup without exposing internal details', async () => {
    listPublicTestsMock.mockRejectedValue(new Error('Private test lookup failure'));

    const response = await GET(new Request(endpoint), context);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'TESTS_UNAVAILABLE' },
    });
  });
});
