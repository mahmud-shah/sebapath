import type { TestPlanAction } from '../types/test-plan-action';
import type { TestPlanState } from '../types/test-plan-state';
import { sharedPlanSchema } from './shared-plan.schema';

export const initialTestPlanState: TestPlanState = {
  hospitalId: null,
  testIds: [],
};

export function testPlanReducer(state: TestPlanState, action: TestPlanAction): TestPlanState {
  switch (action.type) {
    case 'add': {
      if (state.hospitalId !== null && state.hospitalId !== action.hospitalId) {
        return state;
      }

      if (state.testIds.includes(action.testId)) {
        return state;
      }

      return {
        hospitalId: action.hospitalId,
        testIds: [...state.testIds, action.testId],
      };
    }

    case 'remove': {
      if (state.hospitalId !== action.hospitalId || !state.testIds.includes(action.testId)) {
        return state;
      }

      const testIds = state.testIds.filter((testId) => testId !== action.testId);

      return testIds.length === 0
        ? initialTestPlanState
        : {
            hospitalId: state.hospitalId,
            testIds,
          };
    }

    case 'replace': {
      const result = sharedPlanSchema.safeParse(action.plan);

      if (!result.success) {
        return state;
      }

      return {
        hospitalId: result.data.hospitalId,
        testIds: [...result.data.testIds],
      };
    }

    case 'clear':
      return initialTestPlanState;
  }
}
