import { describe, expect, it } from 'vitest';

import { planSharingConfig } from '@/shared/config/plan-sharing';

import { testPlanReducer } from './test-plan-reducer';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

const previous = {
  hospitalId,
  testIds: [firstTestId],
};

describe('shared plan replacement', () => {
  it('replaces the hospital and selection together', () => {
    const result = testPlanReducer(previous, {
      type: 'replace',
      plan: {
        version: planSharingConfig.version,
        hospitalId: otherHospitalId,
        testIds: [secondTestId],
      },
    });

    expect(result).toEqual({
      hospitalId: otherHospitalId,
      testIds: [secondTestId],
    });

    expect(previous).toEqual({
      hospitalId,
      testIds: [firstTestId],
    });
  });

  it('preserves the existing plan when replacement data is invalid', () => {
    const result = testPlanReducer(previous, {
      type: 'replace',
      plan: {
        version: planSharingConfig.version,
        hospitalId: otherHospitalId,
        testIds: [],
      },
    });

    expect(result).toBe(previous);
  });

  it('preserves imported order without retaining the caller array', () => {
    const testIds = [secondTestId, firstTestId];

    const result = testPlanReducer(previous, {
      type: 'replace',
      plan: {
        version: planSharingConfig.version,
        hospitalId,
        testIds,
      },
    });

    expect(result.testIds).toEqual([secondTestId, firstTestId]);
    expect(result.testIds).not.toBe(testIds);

    testIds.reverse();

    expect(result.testIds).toEqual([secondTestId, firstTestId]);
  });
});
