import { describe, expect, it } from 'vitest';

import type { StaffTest } from '../types/staff-test';
import {
  buildStaffTestChange,
  getStaffTestFormValues,
  type StaffTestFormValues,
} from './build-staff-test-change';
import { staffTestChangeSchema } from './staff-test.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const departmentId = '20000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';
const paymentRoomId = '30000000-0000-4000-8000-000000000002';

const test: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: departmentId,
  room_id: roomId,
  payment_room_id: paymentRoomId,
  slug: 'blood-test',
  name_bn: 'রক্ত পরীক্ষা',
  name_en: 'Blood Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: 'সকাল ৮টা–দুপুর ২টা',
  operating_hours_en: '8 am–2 pm',
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: 'পরের কর্মদিবস',
  report_delivery_en: 'Next working day',
  fasting_required: true,
  token_required: false,
  appointment_required: null,
  cost_type: 'paid',
  cost_amount: 150.5,
  price_source: 'Fee list 2026',
  price_verified_at: '2026-01-01T00:00:00.123456+00:00',
  is_active: false,
  revision: 4,
};

function newTestValues(overrides: Partial<StaffTestFormValues> = {}): StaffTestFormValues {
  return {
    ...getStaffTestFormValues(null),
    slug: 'x-ray',
    nameBn: 'এক্স-রে',
    nameEn: 'X-ray',
    departmentId,
    explanationBn: 'বুকের ছবি তোলা হয়।',
    explanationEn: 'An image of the chest is taken.',
    ...overrides,
  };
}

function build(values: StaffTestFormValues, existing: StaffTest | null = null) {
  return buildStaffTestChange(hospitalId, existing, values);
}

describe('getStaffTestFormValues', () => {
  it('starts a new test empty, active, unpriced and with unknown requirements', () => {
    expect(getStaffTestFormValues(null)).toEqual({
      slug: '',
      nameBn: '',
      nameEn: '',
      departmentId: '',
      explanationBn: '',
      explanationEn: '',
      roomId: '',
      paymentRoomId: '',
      operatingHoursBn: '',
      operatingHoursEn: '',
      sampleCollectionHoursBn: '',
      sampleCollectionHoursEn: '',
      reportDeliveryBn: '',
      reportDeliveryEn: '',
      fastingRequired: '',
      tokenRequired: '',
      appointmentRequired: '',
      costType: '',
      costAmount: '',
      priceSource: '',
      priceVerified: false,
      isActive: true,
    });
  });

  it('fills the form from an existing test without carrying over verification', () => {
    expect(getStaffTestFormValues(test)).toEqual({
      slug: 'blood-test',
      nameBn: 'রক্ত পরীক্ষা',
      nameEn: 'Blood Test',
      departmentId,
      explanationBn: 'রক্তের নমুনা নেওয়া হয়।',
      explanationEn: 'A blood sample is taken.',
      roomId,
      paymentRoomId,
      operatingHoursBn: 'সকাল ৮টা–দুপুর ২টা',
      operatingHoursEn: '8 am–2 pm',
      sampleCollectionHoursBn: '',
      sampleCollectionHoursEn: '',
      reportDeliveryBn: 'পরের কর্মদিবস',
      reportDeliveryEn: 'Next working day',
      fastingRequired: 'yes',
      tokenRequired: 'no',
      appointmentRequired: '',
      costType: 'paid',
      costAmount: '150.5',
      priceSource: 'Fee list 2026',
      priceVerified: false,
      isActive: false,
    });
  });

  it('leaves the amount empty for a free test', () => {
    expect(getStaffTestFormValues({ ...test, cost_type: 'free', cost_amount: 0 }).costAmount).toBe(
      '',
    );
  });
});

describe('buildStaffTestChange', () => {
  it('builds a valid new test with optional details left out', () => {
    const change = build(newTestValues());

    expect(change).toEqual({
      hospitalId,
      testId: null,
      departmentId,
      roomId: null,
      paymentRoomId: null,
      slug: 'x-ray',
      nameBn: 'এক্স-রে',
      nameEn: 'X-ray',
      explanationBn: 'বুকের ছবি তোলা হয়।',
      explanationEn: 'An image of the chest is taken.',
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
    });
    expect(staffTestChangeSchema.safeParse(change).success).toBe(true);
  });

  it('rebuilds an unchanged existing test with its identity and revision', () => {
    const change = build(getStaffTestFormValues(test), test);

    expect(change).toMatchObject({
      testId: test.test_id,
      roomId,
      paymentRoomId,
      operatingHoursBn: 'সকাল ৮টা–দুপুর ২টা',
      sampleCollectionHoursBn: null,
      fastingRequired: true,
      tokenRequired: false,
      appointmentRequired: null,
      costType: 'paid',
      costAmount: 150.5,
      priceSource: 'Fee list 2026',
      priceVerified: false,
      isActive: false,
      expectedRevision: 4,
    });
    expect(staffTestChangeSchema.safeParse(change).success).toBe(true);
  });

  it('leaves an empty department for validation to reject', () => {
    const change = build(newTestValues({ departmentId: '' }));
    const result = staffTestChangeSchema.safeParse(change);

    expect(change.departmentId).toBe('');
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['departmentId']);
  });

  it('treats whitespace-only optional text as not provided', () => {
    expect(build(newTestValues({ reportDeliveryBn: '   ', reportDeliveryEn: '\n' }))).toMatchObject(
      { reportDeliveryBn: null, reportDeliveryEn: null },
    );
  });

  it.each([
    { input: '150', amount: 150 },
    { input: ' 150.50 ', amount: 150.5 },
    { input: '১৫০', amount: 150 },
    { input: '৯৯৯৯৯৯৯৯.৯৯', amount: 99_999_999.99 },
    { input: '0.01', amount: 0.01 },
  ])('reads the amount $input', ({ input, amount }) => {
    expect(build(newTestValues({ costType: 'paid', costAmount: input })).costAmount).toBe(amount);
  });

  it.each(['1,500', '10.005', '-5', '150 taka', '১৫০.৫০৫', '123456789', '.5', '5.'])(
    'marks the amount %j as invalid',
    (input) => {
      const change = build(newTestValues({ costType: 'subsidized', costAmount: input }));
      const result = staffTestChangeSchema.safeParse(change);

      expect(change.costAmount).toBeNaN();
      expect(result.error?.issues.map((issue) => issue.path[0])).toContain('costAmount');
    },
  );

  it('allows a subsidized or paid test without an amount', () => {
    expect(build(newTestValues({ costType: 'paid', costAmount: ' ' })).costAmount).toBeNull();
  });

  it('records a free test as zero whatever the hidden amount field holds', () => {
    expect(build(newTestValues({ costType: 'free', costAmount: '150' })).costAmount).toBe(0);
  });

  it('drops leftover price details when no price type is chosen', () => {
    expect(
      build(
        newTestValues({
          costType: '',
          costAmount: '150',
          priceSource: 'Fee list 2026',
          priceVerified: true,
        }),
      ),
    ).toMatchObject({ costType: null, costAmount: null, priceSource: null, priceVerified: false });
  });

  it('passes the verification tick through for validation', () => {
    const verified = build(
      newTestValues({
        costType: 'paid',
        costAmount: '150',
        priceSource: 'Fee list 2026',
        priceVerified: true,
      }),
    );
    const missingSource = build(
      newTestValues({ costType: 'paid', costAmount: '150', priceVerified: true }),
    );

    expect(staffTestChangeSchema.safeParse(verified).success).toBe(true);
    expect(
      staffTestChangeSchema.safeParse(missingSource).error?.issues.map((issue) => issue.path[0]),
    ).toEqual(['priceVerified']);
  });

  it.each([
    { value: 'yes', expected: true },
    { value: 'no', expected: false },
    { value: '', expected: null },
  ] as const)('maps requirement $value to $expected', ({ value, expected }) => {
    expect(
      build(
        newTestValues({ fastingRequired: value, tokenRequired: value, appointmentRequired: value }),
      ),
    ).toMatchObject({
      fastingRequired: expected,
      tokenRequired: expected,
      appointmentRequired: expected,
    });
  });
});
