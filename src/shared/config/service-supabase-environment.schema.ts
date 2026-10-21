import { z } from 'zod';

export const serviceSupabaseEnvironmentSchema = z.object({
  SUPABASE_SECRET_KEY: z
    .string()
    .trim()
    .startsWith('sb_secret_')
    .min('sb_secret_'.length + 1)
    .regex(/^\S+$/),
});
