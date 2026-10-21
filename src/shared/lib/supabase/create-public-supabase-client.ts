import 'server-only';

import { createClient } from '@supabase/supabase-js';

import { getSupabaseEnvironment } from '@/shared/config/get-supabase-environment';

import type { Database } from './database.types';

export function createPublicSupabaseClient() {
  const environment = getSupabaseEnvironment();

  return createClient<Database>(
    environment.NEXT_PUBLIC_SUPABASE_URL,
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
}
