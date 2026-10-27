import { z } from 'zod';

export const hospitalAdminChangeSchema = z
  .strictObject({
    hospitalId: z.uuid(),
    userId: z.uuid(),
    isActive: z.boolean(),
    expectedRevision: z.int().min(0).nullable(),
  })
  .refine((value) => value.isActive || value.expectedRevision !== null, {
    path: ['expectedRevision'],
    message: 'Revoking access requires an existing membership revision.',
  });
