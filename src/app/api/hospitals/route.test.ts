import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listPublicHospitals } from '@/features/hospitals/services/list-public-hospitals';

import type { PublicHospital } from '@/features/hospitals/types/public-hospital';

import { GET } from './route';

vi.mock('@/features/hospitals/services/list-public-hospitals', () => ({
  listPublicHospitals: vi.fn(),
}));

const listPublicHospitalsMock = vi.mocked(listPublicHospitals);

const hospital: PublicHospital = {
  hospital_id: '10000000-0000-4000-8000-000000000001',
  slug: 'dhaka-medical-college-hospital',
  name_bn: 'ঢাকা মেডিকেল কলেজ হাসপাতাল — ডেমো',
  name_en: 'Dhaka Medical College Hospital — Demo',
  helpline: null,
  helpline_verified_at: null,
  is_demo: true,
  updated_at: '2026-10-21T00:00:00.000Z',
};

describe('GET /api/hospitals', () => {
  beforeEach(() => {
    listPublicHospitalsMock.mockReset();
  });

  it('returns hospitals with Bangla names, demo status and unknown values intact', async () => {
    listPublicHospitalsMock.mockResolvedValue([hospital]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.json()).toEqual({
      data: [hospital],
    });
  });

  it('returns an empty list when no hospitals are available', async () => {
    listPublicHospitalsMock.mockResolvedValue([]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [],
    });
  });

  it('returns a controlled error without exposing internal failure details', async () => {
    listPublicHospitalsMock.mockRejectedValue(
      new Error('Internal connection details must not be returned'),
    );

    const response = await GET();

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: {
        code: 'HOSPITALS_UNAVAILABLE',
      },
    });
  });
});
