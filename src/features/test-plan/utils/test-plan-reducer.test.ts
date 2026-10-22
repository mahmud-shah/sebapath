import { describe, expect, it } from 'vitest';

import { initialTestPlanState, testPlanReducer } from './test-plan-reducer';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

describe('test plan selection', () => {
  it('starts a plan with the selected hospital and test', () => {
    const result = testPlanReducer(initialTestPlanState, {
      type: 'add',
      hospitalId,
      testId: firstTestId,
    });

    expect(result).toEqual({
      hospitalId,
      testIds: [firstTestId],
    });
    expect(initialTestPlanState).toEqual({
      hospitalId: null,
      testIds: [],
    });
  });

  it('preserves selection order without changing the previous state', () => {
    const previous = {
      hospitalId,
      testIds: [firstTestId],
    };

    const result = testPlanReducer(previous, {
      type: 'add',
      hospitalId,
      testId: secondTestId,
    });

    expect(result.testIds).toEqual([firstTestId, secondTestId]);
    expect(previous.testIds).toEqual([firstTestId]);
  });

  it('does not add a duplicate test', () => {
    const previous = {
      hospitalId,
      testIds: [firstTestId],
    };

    expect(
      testPlanReducer(previous, {
        type: 'add',
        hospitalId,
        testId: firstTestId,
      }),
    ).toBe(previous);
  });

  it('preserves the current plan when another hospital is selected', () => {
    const previous = {
      hospitalId,
      testIds: [firstTestId],
    };

    expect(
      testPlanReducer(previous, {
        type: 'add',
        hospitalId: otherHospitalId,
        testId: secondTestId,
      }),
    ).toBe(previous);
  });

  it('removes only the requested test', () => {
    const previous = {
      hospitalId,
      testIds: [firstTestId, secondTestId],
    };

    const result = testPlanReducer(previous, {
      type: 'remove',
      hospitalId,
      testId: firstTestId,
    });

    expect(result).toEqual({
      hospitalId,
      testIds: [secondTestId],
    });
    expect(previous.testIds).toEqual([firstTestId, secondTestId]);
  });

  it('ignores removal requests from another hospital', () => {
    const previous = {
      hospitalId,
      testIds: [firstTestId],
    };

    expect(
      testPlanReducer(previous, {
        type: 'remove',
        hospitalId: otherHospitalId,
        testId: firstTestId,
      }),
    ).toBe(previous);
  });

  it('ignores removal of an unselected test', () => {
    const previous = {
      hospitalId,
      testIds: [firstTestId],
    };

    expect(
      testPlanReducer(previous, {
        type: 'remove',
        hospitalId,
        testId: secondTestId,
      }),
    ).toBe(previous);
  });

  it('releases the hospital when the last test is removed', () => {
    const result = testPlanReducer(
      {
        hospitalId,
        testIds: [firstTestId],
      },
      {
        type: 'remove',
        hospitalId,
        testId: firstTestId,
      },
    );

    expect(result).toEqual({
      hospitalId: null,
      testIds: [],
    });
  });

  it('allows another hospital after explicitly clearing the plan', () => {
    const cleared = testPlanReducer(
      {
        hospitalId,
        testIds: [firstTestId, secondTestId],
      },
      { type: 'clear' },
    );

    expect(cleared).toEqual({
      hospitalId: null,
      testIds: [],
    });

    const result = testPlanReducer(cleared, {
      type: 'add',
      hospitalId: otherHospitalId,
      testId: secondTestId,
    });

    expect(result).toEqual({
      hospitalId: otherHospitalId,
      testIds: [secondTestId],
    });
  });
});
