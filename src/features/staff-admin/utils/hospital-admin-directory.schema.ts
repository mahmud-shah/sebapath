import { z } from 'zod';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const staffEmailSchema = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .refine((value) => value.length >= 3 && value.length <= 320 && /^[^@\s]+@[^@\s]+$/.test(value), {
    message: 'Enter one complete email address.',
  });

export const hospitalAdminsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const hospitalAdminSchema = z.strictObject({
  user_id: uuidSchema,
  email: z.string().nullable(),
  is_active: z.boolean(),
  revision: z.int().min(0),
});

export const hospitalAdminsResponseSchema = z.strictObject({
  user_id: uuidSchema,
  hospital_id: uuidSchema,
  admins: z
    .array(hospitalAdminSchema)
    .refine((admins) => new Set(admins.map((admin) => admin.user_id)).size === admins.length, {
      message: 'Each admin must appear once.',
    }),
});

export const staffUserLookupSchema = z.strictObject({
  email: staffEmailSchema,
});

export const staffUserLookupResponseSchema = z.strictObject({
  email: z.string(),
  user_id: uuidSchema.nullable(),
});
