import { z } from 'zod';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const superAdminMembershipQuerySchema = z.strictObject({
  userId: uuidSchema,
});

export const superAdminMembershipSchema = z.strictObject({
  user_id: uuidSchema,
  membership: z
    .strictObject({
      is_active: z.boolean(),
      revision: z.int().min(0),
    })
    .nullable(),
});
