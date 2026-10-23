import { planSharingConfig } from '@/shared/config/plan-sharing';

import { sharedPlanSchema, type SharedPlan } from './shared-plan.schema';

export type SharedPlanFragmentResult =
  | Readonly<{ status: 'none' }>
  | Readonly<{ status: 'invalid' }>
  | Readonly<{ status: 'valid'; plan: SharedPlan }>;

export function encodeSharedPlanFragment(value: unknown): string | null {
  const result = sharedPlanSchema.safeParse(value);

  if (!result.success) {
    return null;
  }

  const fragment =
    planSharingConfig.fragmentPrefix + encodeURIComponent(JSON.stringify(result.data));

  return fragment.length <= planSharingConfig.maxFragmentLength ? fragment : null;
}

export function decodeSharedPlanFragment(fragment: string): SharedPlanFragmentResult {
  if (fragment === '' || fragment === '#') {
    return { status: 'none' };
  }

  if (
    fragment.length > planSharingConfig.maxFragmentLength ||
    !fragment.startsWith(planSharingConfig.fragmentPrefix)
  ) {
    return { status: 'invalid' };
  }

  try {
    const encoded = fragment.slice(planSharingConfig.fragmentPrefix.length);
    const value: unknown = JSON.parse(decodeURIComponent(encoded));
    const result = sharedPlanSchema.safeParse(value);

    if (!result.success) {
      return { status: 'invalid' };
    }

    return { status: 'valid', plan: result.data };
  } catch {
    return { status: 'invalid' };
  }
}
