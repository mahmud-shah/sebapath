import { z } from 'zod';

import { testPlanConfig } from '@/shared/config/test-plan';

import type { TestPlanState } from '../types/test-plan-state';

const idSchema = z.uuid().transform((value) => value.toLowerCase());

const storedTestPlanSchema = z.strictObject({
  hospitalId: idSchema,
  testIds: z
    .array(idSchema)
    .min(1)
    .max(testPlanConfig.maxStoredTests)
    .refine((ids) => new Set(ids).size === ids.length),
});

export function readStoredTestPlan(storage: Storage): TestPlanState | null {
  const value = storage.getItem(testPlanConfig.storageKey);

  if (value === null) {
    return null;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }

  const result = storedTestPlanSchema.safeParse(parsed);

  return result.success ? result.data : null;
}

export function writeStoredTestPlan(storage: Storage, state: TestPlanState): void {
  if (state.hospitalId === null || state.testIds.length === 0) {
    storage.removeItem(testPlanConfig.storageKey);
    return;
  }

  storage.setItem(
    testPlanConfig.storageKey,
    JSON.stringify({ hospitalId: state.hospitalId, testIds: state.testIds }),
  );
}
