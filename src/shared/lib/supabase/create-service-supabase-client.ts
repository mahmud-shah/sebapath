import 'server-only';

import { createClient } from '@supabase/supabase-js';

import { getServiceSupabaseEnvironment } from '@/shared/config/get-service-supabase-environment';
import { getSupabaseEnvironment } from '@/shared/config/get-supabase-environment';

import type { Database } from './database.types';

export function createServiceSupabaseClient() {
  const publicEnvironment = getSupabaseEnvironment();
  const serviceEnvironment = getServiceSupabaseEnvironment();

  return createClient<Database>(
    publicEnvironment.NEXT_PUBLIC_SUPABASE_URL,
    serviceEnvironment.SUPABASE_SECRET_KEY,
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
}
