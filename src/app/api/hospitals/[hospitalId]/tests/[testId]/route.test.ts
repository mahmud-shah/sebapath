import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPublicTestDetail } from '@/features/tests/services/get-public-test-detail';

import type { PublicTestDetail } from '@/features/tests/types/public-test-detail';

import { GET } from './route';

vi.mock('@/features/tests/services/get-public-test-detail', () => ({
  getPublicTestDetail: vi.fn(),
}));

const getPublicTestDetailMock = vi.mocked(getPublicTestDetail);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';

const request = new Request(`http://localhost/api/hospitals/${hospitalId}/tests/${testId}`);

const context = {
  params: Promise.resolve({ hospitalId, testId }),
};

const testDetail: PublicTestDetail = {
  test_id: testId,
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  payment_room_id: null,
  slug: 'cbc',
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'Complete Blood Count — Demo',
  explanation_bn: 'শুধু সফটওয়্যার পরীক্ষার জন্য।',
  explanation_en: 'Software testing only.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00.000Z',
  hospital: {
    hospital_id: hospitalId,
    name_bn: 'ঢাকা মেডিকেল কলেজ হাসপাতাল — ডেমো',
    name_en: 'Dhaka Medical College Hospital — Demo',
    is_demo: true,
    helpline: null,
    helpline_verified_at: null,
    map_latitude: null,
    map_longitude: null,
    map_target_type: null,
    map_verified_at: null,
    updated_at: '2026-10-21T00:00:00.000Z',
  },
  department: {
    department_id: '20000000-0000-4000-8000-000000000001',
    name_bn: 'ডেমো প্যাথলজি বিভাগ',
    name_en: 'Demo Pathology Department',
    updated_at: '2026-10-21T00:00:00.000Z',
  },
  room: null,
  payment_room: null,
  aliases: [],
  preparations: [],
  checklist_links: [],
};

describe('GET /api/hospitals/[hospitalId]/tests/[testId]', () => {
  beforeEach(() => {
    getPublicTestDetailMock.mockReset();
  });

  it('preserves Bangla, demo status, unknown values and missing locations', async () => {
    getPublicTestDetailMock.mockResolvedValue(testDetail);

    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      data: testDetail,
    });

    expect(getPublicTestDetailMock).toHaveBeenCalledWith(hospitalId, testId);
  });

  it('returns 404 when the test is unavailable in the selected hospital', async () => {
    getPublicTestDetailMock.mockResolvedValue(null);

    const response = await GET(request, context);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'TEST_NOT_FOUND' },
    });
  });

  it('rejects an invalid hospital ID before database access', async () => {
    const response = await GET(request, {
      params: Promise.resolve({
        hospitalId: 'invalid',
        testId,
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_HOSPITAL_ID' },
    });

    expect(getPublicTestDetailMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid test ID before database access', async () => {
    const response = await GET(request, {
      params: Promise.resolve({
        hospitalId,
        testId: 'invalid',
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_TEST_ID' },
    });

    expect(getPublicTestDetailMock).not.toHaveBeenCalled();
  });

  it('returns a controlled error without exposing internal details', async () => {
    getPublicTestDetailMock.mockRejectedValue(new Error('Private database failure'));

    const response = await GET(request, context);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'TEST_DETAIL_UNAVAILABLE' },
    });
  });
});
