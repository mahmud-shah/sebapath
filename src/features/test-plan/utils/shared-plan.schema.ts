import { z } from 'zod';

import { planSharingConfig } from '@/shared/config/plan-sharing';

const idSchema = z.uuid().transform((value) => value.toLowerCase());

export const sharedPlanSchema = z.strictObject({
  version: z.literal(planSharingConfig.version),
  hospitalId: idSchema,
  testIds: z
    .array(idSchema)
    .min(1)
    .max(planSharingConfig.maxTests)
    .refine((ids) => new Set(ids).size === ids.length),
});

export type SharedPlan = z.infer<typeof sharedPlanSchema>;
