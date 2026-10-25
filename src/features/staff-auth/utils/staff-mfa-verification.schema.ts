import { z } from 'zod';

export const staffMfaVerificationSchema = z.strictObject({
  factorId: z.string().uuid(),
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/),
});
