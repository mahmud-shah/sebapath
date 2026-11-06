import { describe, expect, it } from 'vitest';

import {
  staffDepartmentsQuerySchema,
  staffDepartmentsResponseSchema,
} from './staff-departments-response.schema';

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const department = {
  department_id: '20000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  slug: 'pathology',
  name_bn: 'প্যাথলজি',
  name_en: 'Pathology',
  is_active: true,
  revision: 3,
};

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    departments: [{ ...department }],
  };
}

describe('staff departments query validation', () => {
  it('accepts and normalizes a hospital ID', () => {
    expect(
      staffDepartmentsQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).toEqual({ hospitalId });
  });

  it.each([undefined, null, '', 'invalid', 123])('rejects an invalid hospital ID: %j', (value) => {
    expect(
      staffDepartmentsQuerySchema.safeParse({
        hospitalId: value,
      }).success,
    ).toBe(false);
  });

  it('requires a hospital ID', () => {
    expect(staffDepartmentsQuerySchema.safeParse({}).success).toBe(false);
  });

  it('rejects caller-supplied authority fields', () => {
    expect(
      staffDepartmentsQuerySchema.safeParse({
        hospitalId,
        userId,
        role: 'super-admin',
      }).success,
    ).toBe(false);
  });
});

describe('staff departments response validation', () => {
  it('accepts a valid response', () => {
    expect(staffDepartmentsResponseSchema.parse(response())).toEqual(response());
  });

  it('accepts an empty department list', () => {
    const value = {
      user_id: userId,
      hospital_id: hospitalId,
      departments: [],
    };

    expect(staffDepartmentsResponseSchema.parse(value)).toEqual(value);
  });

  it('preserves inactive departments and their revisions', () => {
    const value = response();
    value.departments[0] = {
      ...department,
      is_active: false,
      revision: 8,
    };

    expect(staffDepartmentsResponseSchema.parse(value)).toEqual(value);
  });

  it('normalizes UUIDs before checking hospital consistency', () => {
    const value = {
      user_id: userId.toUpperCase(),
      hospital_id: hospitalId.toUpperCase(),
      departments: [
        {
          ...department,
          department_id: department.department_id.toUpperCase(),
          hospital_id: hospitalId,
        },
      ],
    };

    expect(staffDepartmentsResponseSchema.parse(value)).toEqual(response());
  });

  it('preserves the supplied department order', () => {
    const secondDepartment = {
      ...department,
      department_id: '20000000-0000-4000-8000-00000000000b',
      slug: 'cardiology',
      name_bn: 'কার্ডিওলজি',
      name_en: 'Cardiology',
    };

    const value = {
      ...response(),
      departments: [department, secondDepartment],
    };

    expect(staffDepartmentsResponseSchema.parse(value).departments).toEqual([
      department,
      secondDepartment,
    ]);
  });

  it('rejects a department belonging to another hospital', () => {
    const value = {
      ...response(),
      departments: [{ ...department, hospital_id: otherHospitalId }],
    };

    expect(staffDepartmentsResponseSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate department IDs with different slugs', () => {
    const value = {
      ...response(),
      departments: [department, { ...department, slug: 'cardiology' }],
    };

    expect(staffDepartmentsResponseSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate department IDs regardless of UUID letter case', () => {
    const value = {
      ...response(),
      departments: [
        department,
        {
          ...department,
          department_id: department.department_id.toUpperCase(),
          slug: 'cardiology',
        },
      ],
    };

    expect(staffDepartmentsResponseSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate slugs with different department IDs', () => {
    const value = {
      ...response(),
      departments: [
        department,
        {
          ...department,
          department_id: '20000000-0000-4000-8000-00000000000b',
        },
      ],
    };

    expect(staffDepartmentsResponseSchema.safeParse(value).success).toBe(false);
  });

  it.each(['user_id', 'hospital_id', 'departments'] as const)('requires the %s field', (field) => {
    const value: Record<string, unknown> = response();
    delete value[field];

    expect(staffDepartmentsResponseSchema.safeParse(value).success).toBe(false);
  });

  it.each(['user_id', 'hospital_id'] as const)('rejects an invalid %s', (field) => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        ...response(),
        [field]: 'invalid',
      }).success,
    ).toBe(false);
  });

  it.each([null, {}, 'departments', 1])('rejects a non-array department list: %j', (value) => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        ...response(),
        departments: value,
      }).success,
    ).toBe(false);
  });

  it('rejects the entire response when one department is invalid', () => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        ...response(),
        departments: [
          department,
          {
            ...department,
            department_id: '20000000-0000-4000-8000-00000000000b',
            slug: 'cardiology',
            revision: -1,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects unsafe revision integers', () => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        ...response(),
        departments: [
          {
            ...department,
            revision: Number.MAX_SAFE_INTEGER + 1,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected response fields', () => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        ...response(),
        role: 'super-admin',
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected department fields', () => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        ...response(),
        departments: [{ ...department, internal_note: 'private' }],
      }).success,
    ).toBe(false);
  });

  it('rejects an API envelope where an RPC response is expected', () => {
    expect(
      staffDepartmentsResponseSchema.safeParse({
        data: response(),
      }).success,
    ).toBe(false);
  });

  it.each([null, undefined, [], 'response', 1])('rejects non-object input: %j', (value) => {
    expect(staffDepartmentsResponseSchema.safeParse(value).success).toBe(false);
  });
});
