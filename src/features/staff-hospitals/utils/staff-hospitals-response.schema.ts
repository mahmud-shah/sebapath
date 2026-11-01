import { z } from 'zod';

import { staffHospitalListSchema } from './staff-hospital.schema';

export const staffHospitalsResponseSchema = z.strictObject({
  user_id: z.uuid().transform((value) => value.toLowerCase()),
  hospitals: staffHospitalListSchema,
});
