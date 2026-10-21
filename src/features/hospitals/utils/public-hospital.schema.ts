import { z } from 'zod';

import type { PublicHospital } from '../types/public-hospital';
import { hospitalIdSchema } from './hospital-id.schema';

export const publicHospitalSchema = z.object({
  hospital_id: hospitalIdSchema,
  slug: z.string().min(1),
  name_bn: z.string().trim().min(1),
  name_en: z.string().trim().min(1),
  helpline: z.string().nullable(),
  helpline_verified_at: z.iso.datetime({ offset: true }).nullable(),
  is_demo: z.boolean(),
  updated_at: z.iso.datetime({ offset: true }),
}) satisfies z.ZodType<PublicHospital>;
