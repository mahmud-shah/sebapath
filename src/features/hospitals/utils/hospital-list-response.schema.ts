import { z } from 'zod';

import { publicHospitalSchema } from './public-hospital.schema';

export const hospitalListResponseSchema = z.object({
  data: z.array(publicHospitalSchema),
});
