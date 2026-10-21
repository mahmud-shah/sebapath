import { z } from 'zod';

import type { PublicTestSummary } from '../types/public-test-summary';

export const publicTestSummarySchema = z.object({
  test_id: z.uuid(),
  hospital_id: z.uuid(),
  department_id: z.uuid(),
  room_id: z.uuid().nullable(),
  slug: z.string().min(1),
  name_bn: z.string().trim().min(1),
  name_en: z.string().trim().min(1),
  fasting_required: z.boolean().nullable(),
  cost_type: z.enum(['free', 'subsidized', 'paid']).nullable(),
  cost_amount: z.number().finite().nonnegative().nullable(),
  price_verified_at: z.iso.datetime({ offset: true }).nullable(),
  updated_at: z.iso.datetime({ offset: true }),
}) satisfies z.ZodType<PublicTestSummary>;
