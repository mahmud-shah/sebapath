import { sharedPlanSchema, type SharedPlan } from '../utils/shared-plan.schema';
import { fetchPlanTest } from './fetch-plan-test';

export type SharedPlanPreview = Readonly<{
  plan: SharedPlan;
  tests: readonly Awaited<ReturnType<typeof fetchPlanTest>>[];
}>;

export async function loadSharedPlanPreview(
  value: unknown,
  signal: AbortSignal,
): Promise<SharedPlanPreview> {
  const plan = sharedPlanSchema.parse(value);
  const tests: Awaited<ReturnType<typeof fetchPlanTest>>[] = [];

  for (const testId of plan.testIds) {
    if (signal.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    const test = await fetchPlanTest(plan.hospitalId, testId, signal);
    tests.push(test);
  }

  if (signal.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  return { plan, tests };
}
