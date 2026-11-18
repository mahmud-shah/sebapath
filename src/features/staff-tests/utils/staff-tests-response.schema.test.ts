import { describe, expect, it } from 'vitest';

import type { StaffTest } from '../types/staff-test';
import { staffTestsQuerySchema, staffTestsResponseSchema } from './staff-tests-response.schema';

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const otherTestId = '40000000-0000-4000-8000-000000000002';

const test: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  payment_room_id: null,
  slug: 'blood-test',
  name_bn: 'রক্ত পরীক্ষা',
  name_en: 'Blood Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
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
  revision: 2,
};

function listing(tests: unknown[] = [test]) {
  return { user_id: userId, hospital_id: hospitalId, tests };
}

function accepts(input: unknown) {
  return staffTestsResponseSchema.safeParse(input).success;
}

describe('staff test listing query', () => {
  it('normalizes the hospital ID', () => {
    expect(staffTestsQuerySchema.parse({ hospitalId: hospitalId.toUpperCase() })).toEqual({
      hospitalId,
    });
  });

  it.each([{}, { hospitalId: 'invalid' }, { hospitalId: null }, { hospitalId, role: 'admin' }])(
    'rejects query %j',
    (input) => {
      expect(staffTestsQuerySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('staff test listing response', () => {
  it('accepts an authorized listing', () => {
    expect(staffTestsResponseSchema.parse(listing())).toEqual(listing());
  });

  it('accepts an empty listing', () => {
    expect(accepts(listing([]))).toBe(true);
  });

  it('accepts distinct tests and preserves their order', () => {
    const tests = [test, { ...test, test_id: otherTestId, slug: 'urine-test' }];

    expect(staffTestsResponseSchema.parse(listing(tests)).tests).toEqual(tests);
  });

  it('normalizes returned UUIDs', () => {
    const parsed = staffTestsResponseSchema.parse({
      user_id: userId.toUpperCase(),
      hospital_id: hospitalId.toUpperCase(),
      tests: [{ ...test, hospital_id: hospitalId.toUpperCase() }],
    });

    expect(parsed.user_id).toBe(userId);
    expect(parsed.hospital_id).toBe(hospitalId);
  });

  it.each<{ name: string; tests: unknown[] }>([
    { name: 'a test from another hospital', tests: [{ ...test, hospital_id: otherHospitalId }] },
    { name: 'a duplicate test ID', tests: [test, { ...test, slug: 'urine-test' }] },
    { name: 'a duplicate slug', tests: [test, { ...test, test_id: otherTestId }] },
    {
      name: 'a duplicate test ID differing only in case',
      tests: [test, { ...test, test_id: test.test_id.toUpperCase(), slug: 'urine-test' }],
    },
    { name: 'an invalid test', tests: [{ ...test, cost_type: 'free', cost_amount: 10 }] },
  ])('rejects $name', ({ tests }) => {
    expect(accepts(listing(tests))).toBe(false);
  });

  it.each([
    null,
    {},
    [],
    { data: listing() },
    { ...listing(), role: 'super-admin' },
    { ...listing(), user_id: 'invalid' },
  ])('rejects malformed response %j', (input) => {
    expect(accepts(input)).toBe(false);
  });
});
