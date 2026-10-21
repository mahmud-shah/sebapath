import { beforeEach, describe, expect, it, vi } from 'vitest';

import { publicHospitalExists } from '@/features/hospitals/services/public-hospital-exists';
import { listPublicNotices } from '@/features/notices/services/list-public-notices';

import type { PublicNotice } from '@/features/notices/types/public-notice';

import { GET } from './route';

vi.mock('@/features/hospitals/services/public-hospital-exists', () => ({
  publicHospitalExists: vi.fn(),
}));

vi.mock('@/features/notices/services/list-public-notices', () => ({
  listPublicNotices: vi.fn(),
}));

const publicHospitalExistsMock = vi.mocked(publicHospitalExists);
const listPublicNoticesMock = vi.mocked(listPublicNotices);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const endpoint = `http://localhost/api/hospitals/${hospitalId}/notices`;

const context = {
  params: Promise.resolve({ hospitalId }),
};

const notice: PublicNotice = {
  notice_id: '70000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  test_id: null,
  room_id: null,
  title_bn: 'ডেমো তথ্য',
  title_en: 'Demonstration information',
  message_bn: 'এটি পরীক্ষামূলক তথ্য।',
  message_en: 'This is demonstration information.',
  notice_type: 'general',
  starts_at: '2026-10-20T00:00:00.000Z',
  ends_at: null,
  updated_at: '2026-10-21T00:00:00.000Z',
};

describe('GET /api/hospitals/[hospitalId]/notices', () => {
  beforeEach(() => {
    publicHospitalExistsMock.mockReset();
    listPublicNoticesMock.mockReset();

    publicHospitalExistsMock.mockResolvedValue(true);
    listPublicNoticesMock.mockResolvedValue({
      data: [],
      pagination: {
        page: 1,
        page_size: 20,
        has_more: false,
      },
    });
  });

  it('returns notices and passes validated pagination to the service', async () => {
    const result = {
      data: [notice],
      pagination: {
        page: 1,
        page_size: 2,
        has_more: false,
      },
    };

    listPublicNoticesMock.mockResolvedValue(result);

    const response = await GET(new Request(`${endpoint}?page=1&pageSize=2`), context);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(result);
    expect(publicHospitalExistsMock).toHaveBeenCalledWith(hospitalId);
    expect(listPublicNoticesMock).toHaveBeenCalledWith(hospitalId, 1, 2);
  });

  it('uses defaults and supports an empty notice list', async () => {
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

    expect(listPublicNoticesMock).toHaveBeenCalledWith(hospitalId, 1, 20);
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
    expect(listPublicNoticesMock).not.toHaveBeenCalled();
  });

  it.each(['page=0', 'pageSize=51', 'unknown=value', 'page=1&page=2'])(
    'rejects invalid query parameters: %s',
    async (query) => {
      const response = await GET(new Request(`${endpoint}?${query}`), context);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: { code: 'INVALID_NOTICE_QUERY' },
      });

      expect(publicHospitalExistsMock).not.toHaveBeenCalled();
      expect(listPublicNoticesMock).not.toHaveBeenCalled();
    },
  );

  it('returns 404 for an unavailable hospital', async () => {
    publicHospitalExistsMock.mockResolvedValue(false);

    const response = await GET(new Request(endpoint), context);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'HOSPITAL_NOT_FOUND' },
    });

    expect(listPublicNoticesMock).not.toHaveBeenCalled();
  });

  it.each(['hospital', 'notices'] as const)(
    'handles a failed %s lookup without exposing internal details',
    async (source) => {
      const failure = new Error('Private database failure');

      if (source === 'hospital') {
        publicHospitalExistsMock.mockRejectedValue(failure);
      } else {
        listPublicNoticesMock.mockRejectedValue(failure);
      }

      const response = await GET(new Request(endpoint), context);

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: { code: 'NOTICES_UNAVAILABLE' },
      });
    },
  );
});
