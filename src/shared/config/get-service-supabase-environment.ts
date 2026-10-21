import 'server-only';

import { serviceSupabaseEnvironmentSchema } from './service-supabase-environment.schema';

export function getServiceSupabaseEnvironment() {
  const result = serviceSupabaseEnvironmentSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });

  if (!result.success) {
    throw new Error('Invalid server Supabase configuration. Check SUPABASE_SECRET_KEY.');
  }

  return result.data;
}
