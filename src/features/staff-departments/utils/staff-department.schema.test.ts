import { describe, expect, it } from 'vitest';

import { staffDepartmentChangeSchema, staffDepartmentSchema } from './staff-department.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const departmentId = 'a2000000-0000-4000-8000-000000000001';

const newDepartment = {
  hospitalId,
  departmentId: null,
  slug: 'clinical-pathology',
  nameBn: 'ক্লিনিক্যাল প্যাথলজি',
  nameEn: 'Clinical Pathology',
  isActive: true,
  expectedRevision: null,
};

const existingDepartment = {
  ...newDepartment,
  departmentId,
  expectedRevision: 0,
};

const savedDepartment = {
  department_id: departmentId,
  hospital_id: hospitalId,
  slug: 'clinical-pathology',
  name_bn: 'ক্লিনিক্যাল প্যাথলজি',
  name_en: 'Clinical Pathology',
  is_active: true,
  revision: 0,
};

describe('staff department change validation', () => {
  it('accepts creation with explicit null identity and revision', () => {
    expect(staffDepartmentChangeSchema.parse(newDepartment)).toEqual(newDepartment);
  });

  it('accepts creating an inactive department', () => {
    const input = { ...newDepartment, isActive: false };

    expect(staffDepartmentChangeSchema.parse(input)).toEqual(input);
  });

  it.each([true, false])('accepts an existing department with isActive=%s', (isActive) => {
    const input = { ...existingDepartment, isActive };

    expect(staffDepartmentChangeSchema.parse(input)).toEqual(input);
  });

  it('normalizes UUID case and ordinary spaces around names', () => {
    const result = staffDepartmentChangeSchema.parse({
      ...existingDepartment,
      departmentId: departmentId.toUpperCase(),
      nameBn: '  ক্লিনিক্যাল প্যাথলজি  ',
      nameEn: '  Clinical Pathology  ',
    });

    expect(result.departmentId).toBe(departmentId);
    expect(result.nameBn).toBe(newDepartment.nameBn);
    expect(result.nameEn).toBe(newDepartment.nameEn);
  });

  it('rejects a revision supplied for a new department', () => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...newDepartment,
        expectedRevision: 0,
      }).success,
    ).toBe(false);
  });

  it('rejects an existing department without its revision', () => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...existingDepartment,
        expectedRevision: null,
      }).success,
    ).toBe(false);
  });

  it.each([
    'hospitalId',
    'departmentId',
    'slug',
    'nameBn',
    'nameEn',
    'isActive',
    'expectedRevision',
  ] as const)('requires the %s field', (field) => {
    const input: Record<string, unknown> = { ...newDepartment };
    delete input[field];

    expect(staffDepartmentChangeSchema.safeParse(input).success).toBe(false);
  });

  it.each(['hospitalId', 'departmentId'] as const)('rejects an invalid %s', (field) => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...existingDepartment,
        [field]: 'not-a-uuid',
      }).success,
    ).toBe(false);
  });

  it.each([
    '',
    'x',
    'Clinical-pathology',
    '-pathology',
    'pathology-',
    'clinical--pathology',
    'clinical_pathology',
    'clinical pathology',
    'pathology\n',
    ' pathology',
    'pathology ',
    'a'.repeat(81),
  ])('rejects the invalid slug %j', (slug) => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...newDepartment,
        slug,
      }).success,
    ).toBe(false);
  });

  it.each(['ab', 'a'.repeat(80)])('accepts a slug at a length boundary', (slug) => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...newDepartment,
        slug,
      }).success,
    ).toBe(true);
  });

  it.each(['nameBn', 'nameEn'] as const)('rejects blank or oversized %s', (field) => {
    for (const value of ['', '   ', 'ক'.repeat(161)]) {
      expect(
        staffDepartmentChangeSchema.safeParse({
          ...newDepartment,
          [field]: value,
        }).success,
      ).toBe(false);
    }
  });

  it('accepts names containing exactly 160 Unicode code points', () => {
    const name = '𐐀'.repeat(160);

    expect(name.length).toBe(320);
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...newDepartment,
        nameEn: name,
      }).success,
    ).toBe(true);
  });

  it('rejects names containing more than 160 Unicode code points', () => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...newDepartment,
        nameEn: '𐐀'.repeat(161),
      }).success,
    ).toBe(false);
  });

  it.each(['true', 'false', 1, 0, null])('rejects a non-boolean active flag: %j', (isActive) => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...newDepartment,
        isActive,
      }).success,
    ).toBe(false);
  });

  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '0', ''])(
    'rejects an invalid revision: %s',
    (expectedRevision) => {
      expect(
        staffDepartmentChangeSchema.safeParse({
          ...existingDepartment,
          expectedRevision,
        }).success,
      ).toBe(false);
    },
  );

  it('accepts the largest safe integer as an expected revision', () => {
    expect(
      staffDepartmentChangeSchema.safeParse({
        ...existingDepartment,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }).success,
    ).toBe(true);
  });

  it.each(['actorUserId', 'role', 'revision', 'unexpected'])(
    'rejects the unexpected field %s',
    (field) => {
      expect(
        staffDepartmentChangeSchema.safeParse({
          ...newDepartment,
          [field]: 'unexpected',
        }).success,
      ).toBe(false);
    },
  );

  it.each([null, undefined, [], 'department', 1])('rejects non-object input: %j', (input) => {
    expect(staffDepartmentChangeSchema.safeParse(input).success).toBe(false);
  });
});

describe('saved staff department validation', () => {
  it('accepts the department returned by the save function', () => {
    expect(staffDepartmentSchema.parse(savedDepartment)).toEqual(savedDepartment);
  });

  it('preserves inactive status and the returned revision', () => {
    const input = {
      ...savedDepartment,
      is_active: false,
      revision: 7,
    };

    expect(staffDepartmentSchema.parse(input)).toEqual(input);
  });

  it('normalizes the returned department UUID', () => {
    const result = staffDepartmentSchema.parse({
      ...savedDepartment,
      department_id: departmentId.toUpperCase(),
    });

    expect(result.department_id).toBe(departmentId);
  });

  it.each([
    'department_id',
    'hospital_id',
    'slug',
    'name_bn',
    'name_en',
    'is_active',
    'revision',
  ] as const)('requires the returned %s field', (field) => {
    const input: Record<string, unknown> = { ...savedDepartment };
    delete input[field];

    expect(staffDepartmentSchema.safeParse(input).success).toBe(false);
  });

  it.each(['department_id', 'hospital_id'] as const)('rejects an invalid returned %s', (field) => {
    expect(
      staffDepartmentSchema.safeParse({
        ...savedDepartment,
        [field]: 'invalid',
      }).success,
    ).toBe(false);
  });

  it.each([null, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, '0'])(
    'rejects an invalid returned revision: %j',
    (revision) => {
      expect(
        staffDepartmentSchema.safeParse({
          ...savedDepartment,
          revision,
        }).success,
      ).toBe(false);
    },
  );

  it('rejects a non-boolean returned active flag', () => {
    expect(
      staffDepartmentSchema.safeParse({
        ...savedDepartment,
        is_active: 'false',
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected response fields', () => {
    expect(
      staffDepartmentSchema.safeParse({
        ...savedDepartment,
        actor_user_id: departmentId,
      }).success,
    ).toBe(false);
  });

  it('rejects an API envelope where a department object is expected', () => {
    expect(staffDepartmentSchema.safeParse({ data: savedDepartment }).success).toBe(false);
  });
});
