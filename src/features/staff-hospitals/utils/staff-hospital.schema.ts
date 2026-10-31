import { z } from 'zod';

export const staffHospitalSchema = z.strictObject({
  hospital_id: z.uuid().transform((value) => value.toLowerCase()),
  name_bn: z.string().trim().min(1).max(200),
  name_en: z.string().trim().min(1).max(200),
  is_demo: z.boolean(),
  is_active: z.boolean(),
});

export const staffHospitalListSchema = z
  .array(staffHospitalSchema)
  .refine(
    (hospitals) =>
      new Set(hospitals.map((hospital) => hospital.hospital_id)).size === hospitals.length,
    {
      message: 'Duplicate hospitals are not allowed.',
    },
  );
