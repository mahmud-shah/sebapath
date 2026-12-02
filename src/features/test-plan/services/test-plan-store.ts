import type { TestPlanAction } from '../types/test-plan-action';
import type { TestPlanState } from '../types/test-plan-state';
import { readStoredTestPlan, writeStoredTestPlan } from '../utils/stored-test-plan';
import { initialTestPlanState, testPlanReducer } from '../utils/test-plan-reducer';

export function createTestPlanStore() {
  let current: TestPlanState | null = null;
  const listeners = new Set<() => void>();

  function getSnapshot(): TestPlanState {
    if (current === null) {
      try {
        current = readStoredTestPlan(window.sessionStorage) ?? initialTestPlanState;
      } catch {
        current = initialTestPlanState;
      }
    }

    return current;
  }

  return {
    getSnapshot,

    getServerSnapshot(): TestPlanState {
      return initialTestPlanState;
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    dispatch(action: TestPlanAction): void {
      const next = testPlanReducer(getSnapshot(), action);

      if (next === current) {
        return;
      }

      current = next;

      try {
        writeStoredTestPlan(window.sessionStorage, next);
      } catch {
        // The plan keeps working in memory when the tab cannot store it.
      }

      for (const listener of listeners) {
        listener();
      }
    },
  };
}
