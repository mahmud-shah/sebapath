import { z } from 'zod';

const hospitalIdsSchema = z
  .array(z.uuid())
  .min(1)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Duplicate hospital assignments are not allowed.',
  });

export const staffAccessSchema = z.discriminatedUnion('role', [
  z.strictObject({
    user_id: z.uuid(),
    role: z.literal('none'),
    hospital_ids: z.array(z.uuid()).length(0),
  }),
  z.strictObject({
    user_id: z.uuid(),
    role: z.literal('super-admin'),
    hospital_ids: z.array(z.uuid()).length(0),
  }),
  z.strictObject({
    user_id: z.uuid(),
    role: z.literal('hospital-admin'),
    hospital_ids: hospitalIdsSchema,
  }),
]);
