import { z } from 'zod';

export const staffSignInSchema = z.strictObject({
  email: z.string().trim().email(),
  password: z.string().min(1),
});
