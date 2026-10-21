import { z } from 'zod';

export const supabaseEnvironmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().trim().url().startsWith('https://'),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .trim()
    .startsWith('sb_publishable_')
    .min('sb_publishable_'.length + 1)
    .regex(/^\S+$/),
});
