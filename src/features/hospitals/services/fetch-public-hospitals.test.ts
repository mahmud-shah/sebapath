import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PublicHospital } from '../types/public-hospital';
import { fetchPublicHospitals } from './fetch-public-hospitals';

const fetchMock = vi.fn<typeof fetch>();

const demoHospital = {
  hospital_id: '10000000-0000-4000-8000-000000000001',
  slug: 'dhaka-medical-college-hospital',
  name_bn: 'ঢাকা মেডিকেল কলেজ হাসপাতাল — ডেমো',
  name_en: 'Dhaka Medical College Hospital — Demo',
  helpline: null,
  helpline_verified_at: null,
  is_demo: true,
  updated_at: '2026-10-21T00:00:00+00:00',
} satisfies PublicHospital;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchPublicHospitals', () => {
  it('returns hospital data while preserving its demo status and unknown helpline', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [demoHospital] }));

    await expect(fetchPublicHospitals()).resolves.toEqual([demoHospital]);
  });

  it('accepts an empty hospital list', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [] }));

    await expect(fetchPublicHospitals()).resolves.toEqual([]);
  });

  it('rejects an invalid hospital identifier', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: [
          {
            ...demoHospital,
            hospital_id: 'invalid-id',
          },
        ],
      }),
    );

    await expect(fetchPublicHospitals()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('returns only the fields defined by the public response contract', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: [
          {
            ...demoHospital,
            internal_note: 'This field must not reach the screen',
          },
        ],
        internal_metadata: 'Not part of the public contract',
      }),
    );

    const hospitals = await fetchPublicHospitals();

    expect(hospitals).toEqual([demoHospital]);
    expect(hospitals[0]).not.toHaveProperty('internal_note');
  });
});
