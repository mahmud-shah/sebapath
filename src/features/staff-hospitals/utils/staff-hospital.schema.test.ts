import { describe, expect, it } from 'vitest';

import { staffHospitalListSchema, staffHospitalSchema } from './staff-hospital.schema';

const hospital = {
  hospital_id: 'a0000000-0000-4000-8000-000000000001',
  name_bn: 'ডেমো হাসপাতাল',
  name_en: 'Demo Hospital',
  is_demo: true,
  is_active: true,
};

describe('staff hospital validation', () => {
  it('accepts a hospital summary', () => {
    expect(staffHospitalSchema.parse(hospital)).toEqual(hospital);
  });

  it('preserves inactive status so staff can distinguish unavailable hospitals', () => {
    const result = staffHospitalSchema.parse({
      ...hospital,
      is_active: false,
    });

    expect(result.is_active).toBe(false);
  });

  it('accepts a non-demo hospital without changing its status', () => {
    const result = staffHospitalSchema.parse({
      ...hospital,
      is_demo: false,
    });

    expect(result.is_demo).toBe(false);
  });

  it('normalizes UUID case and surrounding name whitespace', () => {
    expect(
      staffHospitalSchema.parse({
        ...hospital,
        hospital_id: hospital.hospital_id.toUpperCase(),
        name_bn: `  ${hospital.name_bn}  `,
        name_en: `  ${hospital.name_en}  `,
      }),
    ).toEqual(hospital);
  });

  it('rejects an invalid hospital ID', () => {
    expect(
      staffHospitalSchema.safeParse({
        ...hospital,
        hospital_id: 'not-a-uuid',
      }).success,
    ).toBe(false);
  });

  it.each(['name_bn', 'name_en'] as const)('rejects blank %s', (field) => {
    expect(
      staffHospitalSchema.safeParse({
        ...hospital,
        [field]: '   ',
      }).success,
    ).toBe(false);
  });

  it.each(['name_bn', 'name_en'] as const)('rejects an oversized %s', (field) => {
    expect(
      staffHospitalSchema.safeParse({
        ...hospital,
        [field]: 'a'.repeat(201),
      }).success,
    ).toBe(false);
  });

  it.each(['is_demo', 'is_active'] as const)('requires a boolean for %s', (field) => {
    expect(
      staffHospitalSchema.safeParse({
        ...hospital,
        [field]: 'false',
      }).success,
    ).toBe(false);
  });

  it.each(['hospital_id', 'name_bn', 'name_en', 'is_demo', 'is_active'] as const)(
    'requires %s',
    (field) => {
      const input: Record<string, unknown> = { ...hospital };
      delete input[field];

      expect(staffHospitalSchema.safeParse(input).success).toBe(false);
    },
  );

  it('rejects unexpected fields', () => {
    expect(
      staffHospitalSchema.safeParse({
        ...hospital,
        role: 'super-admin',
      }).success,
    ).toBe(false);
  });

  it.each([null, undefined, 'hospital', 1, []])('rejects non-object input: %j', (input) => {
    expect(staffHospitalSchema.safeParse(input).success).toBe(false);
  });
});

describe('staff hospital list validation', () => {
  it('accepts an empty list', () => {
    expect(staffHospitalListSchema.parse([])).toEqual([]);
  });

  it('accepts distinct hospitals and preserves their order', () => {
    const secondHospital = {
      ...hospital,
      hospital_id: 'a0000000-0000-4000-8000-000000000002',
      name_en: 'Second Hospital',
    };

    expect(staffHospitalListSchema.parse([hospital, secondHospital])).toEqual([
      hospital,
      secondHospital,
    ]);
  });

  it('rejects duplicate hospital IDs', () => {
    expect(staffHospitalListSchema.safeParse([hospital, hospital]).success).toBe(false);
  });

  it('rejects duplicate IDs even when their letter case differs', () => {
    expect(
      staffHospitalListSchema.safeParse([
        hospital,
        {
          ...hospital,
          hospital_id: hospital.hospital_id.toUpperCase(),
        },
      ]).success,
    ).toBe(false);
  });

  it('rejects the list when one hospital is invalid', () => {
    expect(
      staffHospitalListSchema.safeParse([
        hospital,
        {
          ...hospital,
          hospital_id: 'invalid',
        },
      ]).success,
    ).toBe(false);
  });

  it('rejects a non-array response', () => {
    expect(staffHospitalListSchema.safeParse({ data: [hospital] }).success).toBe(false);
  });
});
