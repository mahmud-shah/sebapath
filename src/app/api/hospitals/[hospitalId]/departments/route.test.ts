import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listPublicDepartments } from '@/features/departments/services/list-public-departments';
import { publicHospitalExists } from '@/features/hospitals/services/public-hospital-exists';

import type { PublicDepartment } from '@/features/departments/types/public-department';

import { GET } from './route';

vi.mock('@/features/departments/services/list-public-departments', () => ({
  listPublicDepartments: vi.fn(),
}));

vi.mock('@/features/hospitals/services/public-hospital-exists', () => ({
  publicHospitalExists: vi.fn(),
}));

const listPublicDepartmentsMock = vi.mocked(listPublicDepartments);
const publicHospitalExistsMock = vi.mocked(publicHospitalExists);

const hospitalId = '10000000-0000-4000-8000-000000000001';

const request = new Request(`http://localhost/api/hospitals/${hospitalId}/departments`);

const context = {
  params: Promise.resolve({ hospitalId }),
};

const department: PublicDepartment = {
  department_id: '20000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  slug: 'demo-pathology',
  name_bn: 'প্যাথলজি — ডেমো',
  name_en: 'Pathology — Demo',
  updated_at: '2026-10-21T00:00:00.000Z',
};

describe('GET /api/hospitals/[hospitalId]/departments', () => {
  beforeEach(() => {
    publicHospitalExistsMock.mockReset();
    listPublicDepartmentsMock.mockReset();

    publicHospitalExistsMock.mockResolvedValue(true);
    listPublicDepartmentsMock.mockResolvedValue([]);
  });

  it('returns departments for the requested hospital', async () => {
    listPublicDepartmentsMock.mockResolvedValue([department]);

    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      data: [department],
    });

    expect(publicHospitalExistsMock).toHaveBeenCalledWith(hospitalId);
    expect(listPublicDepartmentsMock).toHaveBeenCalledWith(hospitalId);
  });

  it('returns an empty list for an existing hospital without departments', async () => {
    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [],
    });
  });

  it('rejects an invalid hospital ID before querying the database', async () => {
    const response = await GET(request, {
      params: Promise.resolve({
        hospitalId: 'invalid-hospital',
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'INVALID_HOSPITAL_ID',
      },
    });

    expect(publicHospitalExistsMock).not.toHaveBeenCalled();
    expect(listPublicDepartmentsMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the hospital is unavailable', async () => {
    publicHospitalExistsMock.mockResolvedValue(false);

    const response = await GET(request, context);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: 'HOSPITAL_NOT_FOUND',
      },
    });

    expect(listPublicDepartmentsMock).not.toHaveBeenCalled();
  });

  it('handles a failed hospital lookup without exposing internal details', async () => {
    publicHospitalExistsMock.mockRejectedValue(new Error('Private hospital lookup failure'));

    const response = await GET(request, context);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: {
        code: 'DEPARTMENTS_UNAVAILABLE',
      },
    });

    expect(listPublicDepartmentsMock).not.toHaveBeenCalled();
  });

  it('handles a failed department lookup without exposing internal details', async () => {
    listPublicDepartmentsMock.mockRejectedValue(new Error('Private department lookup failure'));

    const response = await GET(request, context);

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: {
        code: 'DEPARTMENTS_UNAVAILABLE',
      },
    });
  });
});
