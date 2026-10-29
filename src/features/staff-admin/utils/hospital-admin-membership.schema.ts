import { z } from 'zod';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const hospitalAdminMembershipQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
  userId: uuidSchema,
});

export const hospitalAdminMembershipSchema = z.strictObject({
  hospital_id: uuidSchema,
  user_id: uuidSchema,
  membership: z
    .strictObject({
      is_active: z.boolean(),
      revision: z.int().min(0),
    })
    .nullable(),
});
