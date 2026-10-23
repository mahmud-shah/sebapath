import { describe, expect, it } from 'vitest';

import { planSharingConfig } from '@/shared/config/plan-sharing';

import { decodeSharedPlanFragment, encodeSharedPlanFragment } from './shared-plan-fragment';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

const plan = {
  version: planSharingConfig.version,
  hospitalId,
  testIds: [firstTestId, secondTestId],
};

function rawFragment(value: unknown) {
  return '#plan=' + encodeURIComponent(JSON.stringify(value));
}

function makeTestIds(count: number) {
  return Array.from(
    { length: count },
    (_, index) => `40000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  );
}

describe('shared plan fragments', () => {
  it('round-trips a plan while preserving test order', () => {
    const fragment = encodeSharedPlanFragment(plan);

    expect(fragment).not.toBeNull();
    expect(decodeSharedPlanFragment(fragment ?? '')).toEqual({
      status: 'valid',
      plan,
    });
  });

  it.each(['', '#'])('treats %j as no shared plan', (fragment) => {
    expect(decodeSharedPlanFragment(fragment)).toEqual({
      status: 'none',
    });
  });

  it.each([
    '#other=value',
    '#plan=',
    '#plan=%',
    '#plan=%7B',
    rawFragment(null),
    rawFragment([]),
    rawFragment({ ...plan, version: 2 }),
    rawFragment({ ...plan, hospitalId: 'invalid' }),
    rawFragment({ ...plan, testIds: [] }),
    rawFragment({ ...plan, testIds: ['invalid'] }),
    rawFragment({ ...plan, testIds: [firstTestId, firstTestId] }),
    rawFragment({ ...plan, phone: 'unexpected-field' }),
    rawFragment({
      ...plan,
      testIds: makeTestIds(planSharingConfig.maxTests + 1),
    }),
  ])('rejects invalid input %j without throwing', (fragment) => {
    expect(decodeSharedPlanFragment(fragment)).toEqual({
      status: 'invalid',
    });
  });

  it('rejects oversized fragments before decoding', () => {
    const fragment = '#plan=' + 'x'.repeat(planSharingConfig.maxFragmentLength);

    expect(decodeSharedPlanFragment(fragment)).toEqual({
      status: 'invalid',
    });
  });

  it('supports the maximum permitted number of tests', () => {
    const maximumPlan = {
      ...plan,
      testIds: makeTestIds(planSharingConfig.maxTests),
    };

    const fragment = encodeSharedPlanFragment(maximumPlan);

    expect(fragment).not.toBeNull();
    expect(fragment?.length).toBeLessThanOrEqual(planSharingConfig.maxFragmentLength);
    expect(decodeSharedPlanFragment(fragment ?? '')).toEqual({
      status: 'valid',
      plan: maximumPlan,
    });
  });

  it('normalizes uppercase UUIDs', () => {
    const uppercaseId = 'ABCDEFAB-0000-4000-8000-000000000001';

    const result = decodeSharedPlanFragment(rawFragment({ ...plan, testIds: [uppercaseId] }));

    expect(result).toEqual({
      status: 'valid',
      plan: {
        ...plan,
        testIds: [uppercaseId.toLowerCase()],
      },
    });
  });

  it('rejects duplicates that differ only in letter case', () => {
    const id = 'abcdefab-0000-4000-8000-000000000001';

    expect(
      decodeSharedPlanFragment(rawFragment({ ...plan, testIds: [id, id.toUpperCase()] })),
    ).toEqual({ status: 'invalid' });
  });

  it('refuses to encode unexpected fields', () => {
    expect(
      encodeSharedPlanFragment({
        ...plan,
        patientName: 'Unexpected field',
      }),
    ).toBeNull();
  });

  it('does not modify the supplied selection', () => {
    const testIds = Object.freeze([firstTestId, secondTestId]);
    const input = Object.freeze({ ...plan, testIds });

    expect(encodeSharedPlanFragment(input)).not.toBeNull();
    expect(input.testIds).toEqual([firstTestId, secondTestId]);
  });
});
