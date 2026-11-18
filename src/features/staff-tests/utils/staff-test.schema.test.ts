import { describe, expect, it } from 'vitest';

import { staffTestChangeSchema, staffTestSchema } from './staff-test.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const departmentId = '20000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  testId: null,
  departmentId,
  roomId: null,
  paymentRoomId: null,
  slug: 'blood-test',
  nameBn: 'রক্ত পরীক্ষা',
  nameEn: 'Blood Test',
  explanationBn: 'রক্তের নমুনা নেওয়া হয়।',
  explanationEn: 'A blood sample is taken.',
  operatingHoursBn: null,
  operatingHoursEn: null,
  sampleCollectionHoursBn: null,
  sampleCollectionHoursEn: null,
  reportDeliveryBn: null,
  reportDeliveryEn: null,
  fastingRequired: null,
  tokenRequired: null,
  appointmentRequired: null,
  costType: null,
  costAmount: null,
  priceSource: null,
  priceVerified: false,
  isActive: true,
  expectedRevision: null,
};

const saved = {
  test_id: testId,
  hospital_id: hospitalId,
  department_id: departmentId,
  room_id: null,
  payment_room_id: null,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  explanation_bn: change.explanationBn,
  explanation_en: change.explanationEn,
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
  is_active: true,
  revision: 0,
};

function accepts(input: unknown) {
  return staffTestChangeSchema.safeParse(input).success;
}

function acceptsSaved(input: unknown) {
  return staffTestSchema.safeParse(input).success;
}

describe('staff test change validation', () => {
  it('accepts creation with explicit null identity and revision', () => {
    expect(staffTestChangeSchema.parse(change)).toEqual(change);
  });

  it('accepts an existing test with revision zero', () => {
    const input = { ...change, testId, expectedRevision: 0 };

    expect(staffTestChangeSchema.parse(input)).toEqual(input);
  });

  it('accepts a complete test with rooms, timings, requirements and a verified price', () => {
    const input = {
      ...change,
      roomId,
      paymentRoomId: roomId,
      operatingHoursBn: 'সকাল ৮টা–দুপুর ২টা',
      operatingHoursEn: '8 am–2 pm',
      sampleCollectionHoursBn: 'সকাল ৮টা–১১টা',
      sampleCollectionHoursEn: '8–11 am',
      reportDeliveryBn: 'পরের কর্মদিবস',
      reportDeliveryEn: 'Next working day',
      fastingRequired: true,
      tokenRequired: false,
      appointmentRequired: null,
      costType: 'paid',
      costAmount: 150.5,
      priceSource: 'Fee list 2026',
      priceVerified: true,
    };

    expect(staffTestChangeSchema.parse(input)).toEqual(input);
  });

  it('rejects a revision for a new test', () => {
    expect(accepts({ ...change, expectedRevision: 0 })).toBe(false);
  });

  it('rejects an existing test without a revision', () => {
    expect(accepts({ ...change, testId })).toBe(false);
  });

  it.each(Object.keys(change))('requires the %s field explicitly', (field) => {
    const input: Record<string, unknown> = { ...change };
    delete input[field];

    expect(accepts(input)).toBe(false);
  });

  it.each(['hospitalId', 'departmentId'])('requires a valid %s', (field) => {
    expect(accepts({ ...change, [field]: null })).toBe(false);
    expect(accepts({ ...change, [field]: 'invalid' })).toBe(false);
  });

  it.each(['testId', 'roomId', 'paymentRoomId'])('rejects an invalid %s', (field) => {
    expect(accepts({ ...change, [field]: 'invalid' })).toBe(false);
  });

  it('normalizes UUID case', () => {
    expect(
      staffTestChangeSchema.parse({
        ...change,
        hospitalId: hospitalId.toUpperCase(),
        departmentId: departmentId.toUpperCase(),
        roomId: roomId.toUpperCase(),
      }),
    ).toMatchObject({ hospitalId, departmentId, roomId });
  });

  it('trims ordinary spaces from text', () => {
    expect(staffTestChangeSchema.parse({ ...change, nameEn: '  Blood Test  ' }).nameEn).toBe(
      'Blood Test',
    );
  });

  it.each(['ab', 'x'.repeat(120), 'blood-test-2'])('accepts slug %s', (slug) => {
    expect(accepts({ ...change, slug })).toBe(true);
  });

  it.each(['a', 'x'.repeat(121), 'Blood-Test', 'blood--test', '-blood', 'blood_test', ''])(
    'rejects slug %j',
    (slug) => {
      expect(accepts({ ...change, slug })).toBe(false);
    },
  );

  it.each([
    ['nameBn', 240],
    ['nameEn', 240],
    ['explanationBn', 3000],
    ['explanationEn', 3000],
  ] as const)('enforces the length of %s', (field, maxLength) => {
    expect(accepts({ ...change, [field]: 'অ'.repeat(maxLength) })).toBe(true);
    expect(accepts({ ...change, [field]: 'অ'.repeat(maxLength + 1) })).toBe(false);
    expect(accepts({ ...change, [field]: '   ' })).toBe(false);
  });

  it.each([
    ['operatingHoursBn', 'operatingHoursEn', 500],
    ['sampleCollectionHoursBn', 'sampleCollectionHoursEn', 500],
    ['reportDeliveryBn', 'reportDeliveryEn', 1000],
  ] as const)('requires %s and %s together within their limit', (bn, en, maxLength) => {
    expect(accepts({ ...change, [bn]: 'সকাল' })).toBe(false);
    expect(accepts({ ...change, [en]: 'Morning' })).toBe(false);
    expect(accepts({ ...change, [bn]: 'সকাল', [en]: 'x'.repeat(maxLength) })).toBe(true);
    expect(accepts({ ...change, [bn]: 'সকাল', [en]: 'x'.repeat(maxLength + 1) })).toBe(false);
  });

  it.each(['fastingRequired', 'tokenRequired', 'appointmentRequired'])(
    'accepts yes, no and unknown for %s but nothing else',
    (field) => {
      expect(accepts({ ...change, [field]: true })).toBe(true);
      expect(accepts({ ...change, [field]: false })).toBe(true);
      expect(accepts({ ...change, [field]: null })).toBe(true);
      expect(accepts({ ...change, [field]: 'yes' })).toBe(false);
    },
  );

  it.each([
    ['free', 0],
    ['subsidized', null],
    ['subsidized', 50],
    ['paid', null],
    ['paid', 0.01],
    ['paid', 99_999_999.99],
    ['paid', 150.07],
  ] as const)('accepts cost type %s with amount %s', (costType, costAmount) => {
    expect(accepts({ ...change, costType, costAmount })).toBe(true);
  });

  it.each([
    [null, 100],
    ['free', 5],
    ['free', null],
    ['paid', 0],
    ['subsidized', 0],
    ['paid', -1],
    ['paid', 10.005],
    ['paid', 100_000_000],
    ['paid', Number.NaN],
    ['discounted', 100],
    ['paid', '100'],
  ])('rejects cost type %j with amount %j', (costType, costAmount) => {
    expect(accepts({ ...change, costType, costAmount })).toBe(false);
  });

  it('marks the amount when it does not match the cost type', () => {
    const result = staffTestChangeSchema.safeParse({ ...change, costType: 'free', costAmount: 5 });

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['costAmount']);
  });

  it('accepts a price source without verification', () => {
    expect(accepts({ ...change, costType: 'paid', costAmount: 100, priceSource: 'Notice' })).toBe(
      true,
    );
  });

  it.each([
    { costType: 'paid', costAmount: 100, priceSource: null },
    { costType: 'paid', costAmount: null, priceSource: 'Fee list' },
    { costType: null, costAmount: null, priceSource: 'Fee list' },
  ])('rejects verification without an amount and source: %j', (price) => {
    const result = staffTestChangeSchema.safeParse({ ...change, ...price, priceVerified: true });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain('priceVerified');
  });

  it('accepts a verified free test with a source', () => {
    expect(
      accepts({
        ...change,
        costType: 'free',
        costAmount: 0,
        priceSource: 'Government order',
        priceVerified: true,
      }),
    ).toBe(true);
  });

  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, '0'])(
    'rejects expected revision %j',
    (expectedRevision) => {
      expect(accepts({ ...change, testId, expectedRevision })).toBe(false);
    },
  );

  it.each(['true', 1, null])('rejects verification flag %j', (priceVerified) => {
    expect(accepts({ ...change, priceVerified })).toBe(false);
  });

  it.each(['true', 1, null])('rejects active flag %j', (isActive) => {
    expect(accepts({ ...change, isActive })).toBe(false);
  });

  it.each(['actorUserId', 'priceVerifiedAt', 'revision', 'unexpected'])(
    'rejects unexpected request field %s',
    (field) => {
      expect(accepts({ ...change, [field]: 'value' })).toBe(false);
    },
  );

  it.each([null, undefined, [], 'test', 1])('rejects non-object request %j', (input) => {
    expect(accepts(input)).toBe(false);
  });
});

describe('saved staff test validation', () => {
  it('accepts the test returned by the database', () => {
    expect(staffTestSchema.parse(saved)).toEqual(saved);
  });

  it('accepts a verified price with microsecond precision', () => {
    const input = {
      ...saved,
      cost_type: 'paid',
      cost_amount: 150,
      price_source: 'Fee list',
      price_verified_at: '2026-01-01T00:00:00.123456+00:00',
    };

    expect(staffTestSchema.parse(input)).toEqual(input);
  });

  it.each(Object.keys(saved))('requires returned field %s', (field) => {
    const input: Record<string, unknown> = { ...saved };
    delete input[field];

    expect(acceptsSaved(input)).toBe(false);
  });

  it.each(['test_id', 'hospital_id', 'department_id'])('rejects invalid returned %s', (field) => {
    expect(acceptsSaved({ ...saved, [field]: 'invalid' })).toBe(false);
    expect(acceptsSaved({ ...saved, [field]: null })).toBe(false);
  });

  it('rejects an incomplete returned translation pair', () => {
    expect(acceptsSaved({ ...saved, report_delivery_bn: 'পরের দিন' })).toBe(false);
  });

  it('rejects a returned price that does not match its cost type', () => {
    expect(acceptsSaved({ ...saved, cost_type: 'free', cost_amount: 10 })).toBe(false);
  });

  it('rejects a returned verification without a source', () => {
    expect(
      acceptsSaved({
        ...saved,
        cost_type: 'paid',
        cost_amount: 100,
        price_verified_at: '2026-01-01T00:00:00Z',
      }),
    ).toBe(false);
  });

  it.each(['2026-01-01', 'yesterday', '2026-01-01T00:00:00'])(
    'rejects returned verification time %j',
    (price_verified_at) => {
      expect(
        acceptsSaved({
          ...saved,
          cost_type: 'paid',
          cost_amount: 100,
          price_source: 'Fee list',
          price_verified_at,
        }),
      ).toBe(false);
    },
  );

  it.each([null, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, '0'])(
    'rejects returned revision %j',
    (revision) => {
      expect(acceptsSaved({ ...saved, revision })).toBe(false);
    },
  );

  it('rejects unexpected response fields', () => {
    expect(acceptsSaved({ ...saved, internal_note: 'private' })).toBe(false);
  });

  it('rejects an API envelope where a test object is expected', () => {
    expect(acceptsSaved({ data: saved })).toBe(false);
  });
});
