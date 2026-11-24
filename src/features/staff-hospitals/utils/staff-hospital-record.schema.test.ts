import { describe, expect, it } from 'vitest';

import {
  staffHospitalChangeSchema,
  staffHospitalRecordQuerySchema,
  staffHospitalRecordResponseSchema,
  staffHospitalRecordSchema,
} from './staff-hospital-record.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const userId = '98000000-0000-4000-8000-000000000001';

const record = {
  hospital_id: hospitalId,
  slug: 'sylhet-osmani',
  name_bn: 'সিলেট ওসমানী',
  name_en: 'Sylhet Osmani',
  helpline: '16263',
  helpline_verified_at: '2026-01-01T00:00:00+00:00',
  map_latitude: 24.9,
  map_longitude: 91.8,
  map_target_type: 'hospital',
  map_verified_at: '2026-01-01T00:00:00+00:00',
  is_demo: false,
  is_active: true,
  revision: 3,
};

const change = {
  hospitalId: null,
  slug: 'sylhet-osmani',
  nameBn: 'সিলেট ওসমানী',
  nameEn: 'Sylhet Osmani',
  helpline: null,
  helplineVerified: false,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  isDemo: true,
  isActive: false,
  expectedRevision: null,
};

describe('staff hospital record schema', () => {
  it('accepts a full record and lowercases its ID', () => {
    expect(
      staffHospitalRecordSchema.parse({ ...record, hospital_id: hospitalId.toUpperCase() }),
    ).toEqual(record);
  });

  it('accepts a record without helpline or map', () => {
    const empty = {
      ...record,
      helpline: null,
      helpline_verified_at: null,
      map_latitude: null,
      map_longitude: null,
      map_target_type: null,
      map_verified_at: null,
    };

    expect(staffHospitalRecordSchema.parse(empty)).toEqual(empty);
  });

  it.each([
    { helpline_verified_at: null },
    { helpline: null },
    { map_latitude: null },
    { map_verified_at: null },
    { map_target_type: 'building' },
    { map_latitude: 91 },
    { map_longitude: 1.1234567 },
    { slug: 'Upper' },
    { name_bn: ' ' },
    { name_en: 'x'.repeat(201) },
    { helpline: 'x'.repeat(41) },
    { revision: -1 },
    { revision: 0.5 },
    { is_demo: 'false' },
    { unexpected: true },
  ])('rejects record %j', (override) => {
    expect(staffHospitalRecordSchema.safeParse({ ...record, ...override }).success).toBe(false);
  });

  it('requires the response to name the caller', () => {
    expect(
      staffHospitalRecordResponseSchema.parse({ user_id: userId.toUpperCase(), hospital: record }),
    ).toEqual({ user_id: userId, hospital: record });
    expect(staffHospitalRecordResponseSchema.safeParse({ hospital: record }).success).toBe(false);
  });

  it('accepts only a hospital ID query', () => {
    expect(staffHospitalRecordQuerySchema.parse({ hospitalId: hospitalId.toUpperCase() })).toEqual({
      hospitalId,
    });
    expect(staffHospitalRecordQuerySchema.safeParse({ hospitalId, extra: '1' }).success).toBe(
      false,
    );
    expect(staffHospitalRecordQuerySchema.safeParse({ hospitalId: 'x' }).success).toBe(false);
  });
});

describe('staff hospital change schema', () => {
  it('accepts a new hospital and trims names', () => {
    expect(
      staffHospitalChangeSchema.parse({
        ...change,
        nameBn: '  সিলেট ওসমানী ',
        nameEn: ' Sylhet Osmani ',
      }),
    ).toEqual(change);
  });

  it('accepts an edit with a verified helpline and a full map', () => {
    const edit = {
      ...change,
      hospitalId,
      helpline: '+880 2 55165088',
      helplineVerified: true,
      mapLatitude: 23.725123,
      mapLongitude: 90.397542,
      mapTargetType: 'entrance',
      mapVerifiedAt: '2026-01-01T06:00:00.123456+06:00',
      expectedRevision: 4,
    };

    expect(staffHospitalChangeSchema.parse(edit)).toEqual(edit);
  });

  it.each(['16263', '(02) 5516-5088', '+8801700000000', '999'])(
    'accepts callable helpline %s',
    (helpline) => {
      expect(staffHospitalChangeSchema.safeParse({ ...change, helpline }).success).toBe(true);
    },
  );

  it.each(['১৬২৬৩', 'call 16263', '12', '1234567890123456', '+', '16263#1'])(
    'rejects helpline %s that patients cannot call',
    (helpline) => {
      expect(staffHospitalChangeSchema.safeParse({ ...change, helpline }).success).toBe(false);
    },
  );

  it.each([
    [{ expectedRevision: 0 }, 'expectedRevision'],
    [{ hospitalId }, 'expectedRevision'],
    [{ helplineVerified: true }, 'helplineVerified'],
    [{ mapLatitude: 23.7 }, 'mapLongitude'],
    [{ mapLatitude: 23.7, mapLongitude: 90.4, mapTargetType: 'hospital' }, 'mapVerifiedAt'],
    [{ slug: 'a' }, 'slug'],
    [{ slug: 'two--hyphens' }, 'slug'],
    [{ nameBn: '' }, 'nameBn'],
    [{ nameEn: 'x'.repeat(201) }, 'nameEn'],
  ] as const)('rejects %j at %s', (override, path) => {
    const result = staffHospitalChangeSchema.safeParse({ ...change, ...override });

    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path[0] === path)).toBe(true);
  });

  it.each(['hospital_id', 'role', 'helplineVerifiedAt'])('rejects unexpected field %s', (field) => {
    expect(staffHospitalChangeSchema.safeParse({ ...change, [field]: 'x' }).success).toBe(false);
  });

  it('accepts the largest safe revision', () => {
    expect(
      staffHospitalChangeSchema.safeParse({
        ...change,
        hospitalId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }).success,
    ).toBe(true);
  });
});
