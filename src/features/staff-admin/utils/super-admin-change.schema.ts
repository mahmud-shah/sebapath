import { z } from 'zod';

export const superAdminChangeSchema = z
  .strictObject({
    userId: z.uuid(),
    isActive: z.boolean(),
    expectedRevision: z.int().min(0).nullable(),
  })
  .refine((value) => value.isActive || value.expectedRevision !== null, {
    path: ['expectedRevision'],
    message: 'Revoking access requires an existing membership revision.',
  });
